// The emails of the team applications: their wording (built in, or as the
// captains changed it), and sending them.
// Every email goes through siteEmail.sendEmail, which records it in the email log
const siteEmail = require('./email');
const sanitizeHtml = require('sanitize-html');
const { applicationStandard, APPLICATION_RACE_COMMITMENT } = require('./applicationRules');
const { centisToString, escapeHtmlText } = require('./text');
const TeamApplication = require('./models/teamapplication');
const EmailLog = require('./models/emaillog');
const EmailTemplate = require('./models/emailtemplate');

// Tell the applicant their application arrived (the "confirmation"
// template, which the captains can edit). Replies go to the captains; no
// copy to them, they have their own notification. Once sent, the
// application points to it in the email log, like the decision emails.
// A failure is in the email log and never affects the submission.
async function sendApplicationConfirmation(application) {
    if (!application.email) return;
    try {
        const template = await buildDecisionTemplate(application, 'confirmation');
        const body = sanitizeEmailBody(template.body);
        const log = await siteEmail.sendEmail({
            kind: 'application.confirmation',
            to: application.email,
            replyTo: process.env.CAPTAINS_EMAIL || undefined,
            subject: template.subject,
            html: body,
            text: htmlToPlainText(body),
            about: applicationAbout(application)
        });
        if (log && log.status === 'sent') {
            await TeamApplication.updateOne({ _id: application._id }, { $set: { confirmationEmail: sentEmailRecord(log) } });
        }
    } catch (err) {
        console.error('Error with the application confirmation email:', err);
    }
}

// What an email to or about an applicant is about, for the email log
function applicationAbout(application) {
    return { type: 'teamapplication', id: String(application._id), name: application.firstname + ' ' + application.lastname };
}

// An application's record of an email it sent: the email log entry, and
// when and by whom (models/teamapplication.js)
function sentEmailRecord(log) {
    return { emailLog: log._id, sentAt: log.createdAt, sentByUsername: log.sentBy.username };
}

const APPLICATION_EMAIL_FIELDS = ['confirmationEmail', 'approvalEmail', 'rejectionEmail', 'signalEmail'];

// Applications (documents or plain objects) as the browser gets them: each
// email they sent with its subject and body (HTML) from the email log, as
// the Applications page shows them. One query for them all. A single
// application in, a single one out.
async function withSentEmails(applications) {
    const single = !Array.isArray(applications);
    const list = (single ? [applications] : applications).map(function (a) {
        return a && typeof a.toObject === 'function' ? a.toObject() : a;
    });
    const ids = [];
    list.forEach(function (a) {
        APPLICATION_EMAIL_FIELDS.forEach(function (field) {
            if (a && a[field] && a[field].emailLog) ids.push(a[field].emailLog);
        });
    });
    const logs = ids.length ? await EmailLog.find({ _id: { $in: ids } }).select('subject html text').lean() : [];
    const byId = {};
    logs.forEach(function (log) { byId[String(log._id)] = log; });
    list.forEach(function (a) {
        // Applications from before the standard was saved with them
        if (a && !(a.standard && a.standard.key)) a.standard = applicationStandard(a.createdAt);
        APPLICATION_EMAIL_FIELDS.forEach(function (field) {
            const sent = a && a[field];
            if (!sent || !sent.emailLog) return;
            const log = byId[String(sent.emailLog)];
            sent.subject = log ? log.subject : '';
            sent.body = log ? (log.html || log.text || '') : '';
        });
    });
    return single ? list[0] : list;
}

// Notify the captains that a new application landed
function sendApplicationNotification(application) {
    const captainsEmail = process.env.CAPTAINS_EMAIL;
    if (!captainsEmail) return;

    const siteUrl = (process.env.SITE_URL || '').replace(/\/$/, '');
    const name = application.firstname + ' ' + application.lastname;

    const raceLines = application.races.map(function (r, i) {
        return '  ' + (i + 1) + '. ' + r.racename
            + ' (' + new Date(r.racedate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) + ')'
            + ' — ' + (r.racetype ? r.racetype.name : '?')
            + ' in ' + centisToString(r.timeCentiseconds)
            + (r.agegrade != null ? ' (AG: ' + Number(r.agegrade).toFixed(1) + '%)' : ' (AG: n/a)')
            + (r.resultlink ? '\n     ' + r.resultlink : '');
    }).join('\n');

    const body = [
        name + ' has applied to join the MCRRC Racing Team.',
        '',
        'Email: ' + application.email,
        'Gender: ' + application.sex,
        'Date of birth: ' + new Date(application.dateofbirth).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
        '',
        'Recent races:',
        raceLines,
        'Standard: both races at ' + application.standard.minAgeGrade + '%+'
            + (application.standard.minLong > 0 ? ', one of them 5k or longer' : ''),
        '',
        'Current MCRRC club member: ' + (application.isClubMember ? 'Yes' : 'No — not a club member yet'),
        'Committed to ' + APPLICATION_RACE_COMMITMENT + ' races a year: ' + (application.committedToRaces ? 'Yes' : 'No'),
        '',
        'Why they want to join:',
        application.motivation || '—',
        '',
        'Review applications: ' + siteUrl + '/applications',
    ].join('\n');

    siteEmail.sendEmail({
        kind: 'application.notice',
        to: captainsEmail,
        subject: 'New team application — ' + name,
        text: body,
        about: applicationAbout(application)
    });
}

// Decision emails are HTML so the templates can carry links. Captains edit them in
// the dialog, so the body is sanitised before it is stored or sent.
const emailSanitizeOptions = {
    allowedTags: ['a', 'b', 'i', 'u', 'em', 'strong', 'p', 'br', 'ul', 'ol', 'li',
        'h1', 'h2', 'h3', 'h4', 'blockquote', 'span', 'div', 'hr'],
    allowedAttributes: {
        'a': ['href', 'target', 'title', 'rel'],
        'span': ['style'], 'div': ['style'], 'p': ['style']
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: {
        // Links in an email client should always open in a new tab
        'a': sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' })
    }
};

function sanitizeEmailBody(html) {
    return sanitizeHtml(html || '', emailSanitizeOptions);
}

// Plain-text alternative for clients that won't render HTML. Link destinations are
// spelled out, since a bare label is useless without the URL in a text email.
function htmlToPlainText(html) {
    const withBreaks = String(html || '')
        .replace(/<a\b[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, function (match, href, label) {
            const text = label.replace(/<[^>]+>/g, '').trim();
            const url = href.replace(/^mailto:/i, '');
            if (!text) return url;
            return text === url ? text : text + ' (' + url + ')';
        })
        .replace(/<\s*br\s*\/?>/gi, '\n')
        .replace(/<li[^>]*>/gi, '\n  • ')
        .replace(/<\/li\s*>/gi, '')
        .replace(/<\/(p|div|h[1-6]|blockquote|ul|ol)\s*>/gi, '\n')
        .replace(/<hr\s*\/?>/gi, '\n---\n');

    return sanitizeHtml(withBreaks, { allowedTags: [], allowedAttributes: {} })
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        // Keep list items on consecutive lines rather than double-spaced
        .replace(/\n{2,}(\s*•)/g, '\n$1')
        .trim();
}

// The decision emails, as editable templates.
//
// The wording lives here as the built-in default; captains can override
// either one from the applications page, in which case the override is read
// from the EmailTemplate collection instead. Values that vary per applicant
// or per deployment are written as {{placeholders}} rather than being
// interpolated at definition time, so an edited template keeps working.
const EMAIL_TEMPLATE_KEYS = {
    // Sent by itself when someone applies (sendApplicationConfirmation)
    confirmation: 'application_confirmation',
    approval: 'application_approval',
    rejection: 'application_rejection',
    // Sent by hand after approval, with the Signal group chat invite link
    signal: 'application_signal'
};
const EMAIL_TEMPLATE_LABELS = {
    confirmation: 'Confirmation email',
    approval: 'Approval email',
    rejection: 'Rejection email',
    signal: 'Signal invite email'
};

// The emails a captain sends by hand from an application, the field each is
// recorded in, and the status the application must be in for it to apply.
const SENT_EMAILS = {
    approval: { field: 'approvalEmail', status: 'approved' },
    rejection: { field: 'rejectionEmail', status: 'rejected' },
    signal: { field: 'signalEmail', status: 'approved' }
};

function sentEmailType(value) {
    return Object.prototype.hasOwnProperty.call(SENT_EMAILS, value) ? value : 'approval';
}

// A template type from a request: one of the keys above, else approval
function templateType(value) {
    return Object.prototype.hasOwnProperty.call(EMAIL_TEMPLATE_KEYS, value) ? value : 'approval';
}

// Shown in the editor so a captain knows what they can use
const EMAIL_TEMPLATE_PLACEHOLDERS = [
    { token: 'firstname', description: "The applicant's first name" },
    { token: 'lastname', description: "The applicant's last name" },
    { token: 'email', description: "The applicant's email address" },
    { token: 'siteUrl', description: 'Address of this site' },
    { token: 'captainsEmail', description: "The captains' email address" },
    { token: 'signalUrl', description: 'Invite link for the Signal group chat' },
    { token: 'raceCommitment', description: 'Races a member must run per year' },
    { token: 'minAgeGrade', description: 'The age grade (%) the application was judged on' },
    { token: 'submittedDate', description: 'The day the application was submitted' },
    { token: 'races', description: 'The races the applicant submitted, as a list' }
];

function emailTemplateValues(application) {
    return {
        firstname: application.firstname || '',
        lastname: application.lastname || '',
        email: application.email || '',
        siteUrl: (process.env.SITE_URL || '').replace(/\/$/, '') || 'https://raceteam.mcrrc.org',
        captainsEmail: process.env.CAPTAINS_EMAIL || '',
        signalUrl: process.env.SIGNAL_URL || '',
        raceCommitment: String(APPLICATION_RACE_COMMITMENT),
        minAgeGrade: String(((application.standard && application.standard.key) ? application.standard : applicationStandard(application.createdAt)).minAgeGrade),
        submittedDate: new Date(application.createdAt || Date.now()).toLocaleDateString('en-US',
            { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }),
        races: applicationRacesHtml(application.races || [])
    };
}

// The submitted races as an HTML list, for {{races}}. The names come from
// the applicant, so they are escaped.
function applicationRacesHtml(races) {
    if (!races.length) return '';
    return '<ul>' + races.map(function (r) {
        const date = r.racedate ? new Date(r.racedate).toLocaleDateString('en-US',
            { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
        return '<li>' + escapeHtmlText(r.racename || '') + (date ? ' (' + date + ')' : '') +
            (r.racetype && r.racetype.name ? ', ' + escapeHtmlText(r.racetype.name) : '') +
            (r.timeCentiseconds ? ' in ' + centisToString(r.timeCentiseconds) : '') + '</li>';
    }).join('') + '</ul>';
}

// {{token}} -> value. An unknown token is left alone rather than blanked, so
// a typo is visible in the preview instead of silently deleting text.
function renderEmailTemplate(text, values) {
    return String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, function (whole, token) {
        return Object.prototype.hasOwnProperty.call(values, token) ? values[token] : whole;
    });
}

// Tokens written in the template that nothing will fill in — almost always a
// typo, and worth saying so before the email goes to an applicant.
function unknownEmailTokens(text, values) {
    const found = [];
    String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, function (whole, token) {
        if (!Object.prototype.hasOwnProperty.call(values, token) && found.indexOf(token) === -1) {
            found.push(token);
        }
        return whole;
    });
    return found;
}

function defaultDecisionTemplate(type) {
    if (type === 'signal') {
        return {
            subject: 'Join the MCRRC Racing Team Signal chat',
            body: [
                '<p>Hi {{firstname}},</p>',
                '<p>Now that you are officially on the team and have introduced yourself, we also wanted to send along a link to our Signal group chat. The conversation there is usually a bit less "official team business" and a bit more lighthearted/fun.</p>',
                '<p>If you have the Signal app, you can join the chat with this link: <a href="{{signalUrl}}" target="_blank">{{signalUrl}}</a></p>',
                '<p>See you there,<br>The MCRRC Racing Team captains</p>'
            ].join('\n')
        };
    }
    if (type === 'confirmation') {
        return {
            subject: 'We received your MCRRC Racing Team application',
            body: [
                '<p>Hi {{firstname}},</p>',
                '<p>Thank you for applying to the MCRRC Racing Team. We received your application on {{submittedDate}}.</p>',
                '<p>The races you submitted:</p>',
                '{{races}}',
                '<p>The team captains will review your application and get back to you by email. If anything changes in the meantime, just reply to this email.</p>',
                '<p>Thanks again,<br>The MCRRC Racing Team captains</p>'
            ].join('\n')
        };
    }
    if (type === 'rejection') {
        return {
            subject: 'Your MCRRC Racing Team application',
            body: [
                '<p>Hi {{firstname}},</p>',
                '<p>Thank you for your interest in the MCRRC Racing Team, and for taking the time to apply.',
                'After reviewing your application, we\'re not able to offer you a spot on the team at this time.',
                'We\'d genuinely encourage you to apply again once you have new race results to share. You can ',
                'reapply any time at <a href="{{siteUrl}}/apply">{{siteUrl}}/apply</a>.</p>',
                '<p>In the meantime, MCRRC has plenty going on that\'s open to everyone. Take a look at ',
                '<a href="https://mcrrc.org">mcrrc.org</a> for club races, training programs and group runs.</p>',
                '<p>Best of luck with your running,<br>The MCRRC Racing Team captains</p>'
            ].join('\n')
        };
    }

    return {
        subject: 'Welcome to the MCRRC Racing Team, {{firstname}}!',
        body: [
            '<p>Hi {{firstname}},</p>',
            '<p>Great news, your application to join the MCRRC Racing Team has been approved. Welcome aboard!</p>',
            '<p><strong>A few things to get you started:</strong></p>',
            '<ul>',
            '  <li>Nico, one of our racing team members, helps maintain our team\'s results website <a href="{{siteUrl}}" target="_blank" rel="noopener noreferrer">{{siteUrl}}</a>. Please <a href="{{siteUrl}}/signup" target="_blank" rel="noopener noreferrer">register </a> to the site to get started and keep track of your results and requirements. When you complete a race, submit your results to the website so that Nico can update it. As a reminder, we require team members to race at least {{raceCommitment}} times a year and to help out at club events. You can submit both your race results and volunteer positions using the site. </li>',
            '  <li>We\'ll be adding you to our team\'s message board/communication group (MCRRCRacingTeam@groups.io at Groups.io). This is where you will receive all official communication from the team.</li>',
            '  <li>We provide to each team member the coveted orange racing team singlet: <strong>please send us your size and contact us when you are ready to coordonate picking it up.</strong></li>',
            '</ul>',
            '<p><strong>Your bio and photo.</strong> The site carries a bio for each of our',
            'members. Please take a little time and send yours back with the info below. Everything is optional,',
            'of course. Have a look at <a href="{{siteUrl}}/members/charliestern/bio" target="_blank" rel="noopener noreferrer">one of our runners</a>',
            'for inspiration:</p>',
            '<ul>',
            '  <li><strong>A photo</strong></li>',
            '  <li>Name:</li>',
            '  <li>Occupation:</li>',
            '  <li>College/Grad School Alma mater:</li>',
            '  <li>Hometown:</li>',
            '  <li>Favorite race (and why):</li>',
            '  <li>PRs: 5K / 10K / 1/2 Marathon / Marathon:</li>',
            '  <li>Best running/racing moment:</li>',
            '  <li>Running goals:</li>',
            '  <li>Running gear you can\'t live without (and why):</li>',
            '  <li>Fun fact about yourself:</li>',
            '  <li>Running logs: link to your Strava/Garmin Connect or whatever you use and want to share:</li>',
            '</ul>',
            '<p><strong>One last thing- letting the team know about our newest member! </strong> We would love it if you could send out a brief email to the team letting everyone know a little more about you. You can format it however you like. If you are looking for inspiration, grabbing a few facts from your bio above will do the trick. Please try to do this at your earliest convenience so we can keep everyone informed of the latest roster update. You can email the team at MCRRCRacingTeam@groups.io. We will also be announcing your addition to the team through the club\'s weekly Ins &amp; Outs newsletter.</p>',
            '<p>If you have any questions, just reply to this email or write to <a href="mailto:{{captainsEmail}}" target="_blank" rel="noopener noreferrer">{{captainsEmail}}</a> and one of the captains will get back to you.</p>',
            '<p>See you at the races,<br />The MCRRC Racing Team captains</p>'
        ].join('\n')
    };
}

// The template as it stands: the captains' version if there is one, else the
// built-in default. Returns the raw text, placeholders unresolved.
async function storedDecisionTemplate(type) {
    const custom = await EmailTemplate.findOne({ key: EMAIL_TEMPLATE_KEYS[type] }).lean();
    if (custom) {
        return {
            subject: custom.subject,
            body: custom.body,
            isCustom: true,
            updatedAt: custom.updatedAt,
            updatedByUsername: custom.updatedByUsername
        };
    }
    return Object.assign(defaultDecisionTemplate(type), { isCustom: false });
}

// Ready to send: the current template with this applicant's values filled in.
async function buildDecisionTemplate(application, type) {
    const template = await storedDecisionTemplate(type);
    const values = emailTemplateValues(application);
    return {
        subject: renderEmailTemplate(template.subject, values),
        body: renderEmailTemplate(template.body, values)
    };
}

// Decision mail is relayed by Brevo, so the captains have no copy of what went out
// and any reply lands in their inbox with no thread to attach to. Copying them in
// fixes both: same Message-ID, so the applicant's reply threads with their copy.
//
// CAPTAINS_EMAIL_COPY = none (default) | cc | bcc
//   none — no copy; only Reply-To routes replies to the captains
//   bcc  — captains get the copy and the threading, address stays private
//   cc   — captains address is visible to the applicant, and reply-all reaches them
function captainsCopyHeaders() {
    const address = process.env.CAPTAINS_EMAIL;
    if (!address) return {};
    const mode = (process.env.CAPTAINS_EMAIL_COPY || 'none').toLowerCase();
    if (mode === 'cc') return { cc: address };
    if (mode === 'bcc') return { bcc: address };
    return {};
}

// What the captain is told in the send dialog, so the copy is never a surprise
function captainsCopyInfo() {
    const address = process.env.CAPTAINS_EMAIL;
    if (!address) return null;
    const mode = (process.env.CAPTAINS_EMAIL_COPY || 'none').toLowerCase();
    if (mode !== 'cc' && mode !== 'bcc') return null;
    return { mode: mode === 'bcc' ? 'Bcc' : 'Cc', address: address };
}

// An email a captain sends to an applicant from its dialog (approval,
// rejection, Signal invite), with the captains' copy (cc or bcc) as one
// email. The email log entry, or null with no address to send to.
function sendDecisionEmail(application, type, subject, htmlBody, user) {
    return siteEmail.sendEmail(Object.assign({
        kind: 'application.' + type,
        to: application.email,
        replyTo: process.env.CAPTAINS_EMAIL || undefined,
        subject: subject,
        html: htmlBody,
        text: htmlToPlainText(htmlBody),
        sentBy: user,
        about: applicationAbout(application)
    }, captainsCopyHeaders()));
}

// ---- Editable decision-email templates ----------------------------------

function templateSummary(type, template) {
    return Object.assign({
        key: EMAIL_TEMPLATE_KEYS[type],
        type: type,
        label: EMAIL_TEMPLATE_LABELS[type]
    }, template);
}

module.exports = {
    sendApplicationConfirmation,
    sentEmailRecord,
    withSentEmails,
    sendApplicationNotification,
    sanitizeEmailBody,
    htmlToPlainText,
    EMAIL_TEMPLATE_KEYS,
    EMAIL_TEMPLATE_LABELS,
    SENT_EMAILS,
    sentEmailType,
    templateType,
    EMAIL_TEMPLATE_PLACEHOLDERS,
    emailTemplateValues,
    renderEmailTemplate,
    unknownEmailTokens,
    storedDecisionTemplate,
    buildDecisionTemplate,
    captainsCopyInfo,
    sendDecisionEmail,
    templateSummary
};
