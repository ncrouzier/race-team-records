# syntax=docker/dockerfile:1

# ---- build ------------------------------------------------------------------
FROM node:24-bookworm-slim AS build
WORKDIR /app

# bower resolves several of its packages over git, so git has to be present
# before `bower install` runs.
RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./

# devDependencies are needed here, not just in development: the CSS build
# shells out to lessc and clean-css, and the JS build runs terser. A
# production-only install would leave `npm run build` unable to run.
RUN npm ci

COPY .bowerrc bower.json ./

# public/libs is gitignored and exists only after bower populates it, yet the
# LESS build reads the Bootstrap 3 sources out of it and copy:assets pulls the
# FontAwesome and Glyphicons webfonts from it. So this must come before the
# build, and it is why the app needs a Dockerfile rather than plain Nixpacks.
RUN npx bower install --allow-root --config.interactive=false

COPY . .

RUN npm run build

# The runtime does not need the build tooling. sharp and the face detection
# slice — @tensorflow/tfjs-core, @tensorflow/tfjs-backend-wasm,
# @vladmandic/face-api — are real dependencies, used at runtime for profile
# thumbnails and banners (app/faceDetector.js), and survive this prune. The
# full @tensorflow/tfjs package is not installed at all: app/tfjsCore.js
# stands in for it.
RUN npm prune --omit=dev


# ---- runtime ----------------------------------------------------------------
FROM node:24-bookworm-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8090

# curl is only here to give HEALTHCHECK something to call. fonts-inter (the
# site's font) and fontconfig: the year in review's share image is drawn as
# an SVG by sharp, which needs a font on the system to draw its text
# (app/yearInReviewImage.js).
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl ca-certificates fontconfig fonts-inter \
    && rm -rf /var/lib/apt/lists/*

# Copied in ascending order of how often each part changes, so a routine code
# change only invalidates the last few small layers. A single `COPY /app /app`
# would put all ~840MB into one layer and force a full re-pull on every deploy.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/public/libs ./public/libs
COPY --from=build /app/public/images ./public/images
COPY --from=build /app/public/data ./public/data
COPY --from=build /app/public/dist ./public/dist
COPY --from=build /app/public/css ./public/css
COPY --from=build /app/public/views ./public/views
# The result extractor's bookmark is made from this script, fetched as is
COPY --from=build /app/public/bookmarklets ./public/bookmarklets
# The installed site's manifest, service worker and offline page sit at the
# root of public/ (the worker's location sets its scope: the whole site), so
# none of the folder copies above bring them in. Without the manifest, Chrome
# says the site cannot be installed.
COPY --from=build /app/public/manifest.webmanifest /app/public/sw.js /app/public/offline.html ./public/
# public/js and public/less are deliberately absent. They are build inputs:
# the bundle at dist/js/app.min.js and the stylesheet at dist/css/style.min.css
# are what index.ejs loads, and nothing server-side reads either directory.
# Shipping them also meant express.static served every unbundled source file —
# /js/controllers/ToolsCtrl.js and /less/mcrrc.less answered 200 to anyone.
COPY --from=build /app/views ./views
COPY --from=build /app/config ./config
COPY --from=build /app/app ./app
COPY --from=build /app/package.json /app/server.js ./
# Scripts run inside this container: the one-time member photo import, and
# remaking the profile thumbnails (both explained at the top of each)
COPY --from=build /app/scripts/import-member-photos.js /app/scripts/regenerate-profile-thumbnails.js ./scripts/
# One-time data move, run once after the release that brings the email log:
#   docker compose exec app node migrations/move-application-emails-to-log.js [--write]
COPY --from=build /app/migrations/move-application-emails-to-log.js ./migrations/

# Stamped by .github/workflows/deploy.yml so the running site can report which
# image it is. Placed after every COPY on purpose: an ENV change invalidates
# everything below it, and these two change on every single build — up here
# they would defeat the layer split above and force a full re-pull each time.
ARG APP_VERSION=dev
ARG BUILD_DATE=""
ENV APP_VERSION=$APP_VERSION
ENV BUILD_DATE=$BUILD_DATE

USER node

EXPOSE 8090

HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8090/api/health || exit 1

CMD ["node", "server.js"]
