// What the site's page (views/index.ejs) says to its script at once
// (ng/site/start.ts): who is signed in, for the menus, and which version it is.
module.exports = function siteStart(user) {
    const member = user && user.member;
    return {
        user: user ? {
            username: user.username, role: user.role,
            member: member ? {
                _id: member._id, username: member.username, firstname: member.firstname, lastname: member.lastname, hasPhoto: !!member.pictureLink
            } : null
        } : null,
        // Baked into the image at build time; 'dev' when running locally
        version: process.env.APP_VERSION || 'dev',
        built: process.env.BUILD_DATE || ''
    };
};
