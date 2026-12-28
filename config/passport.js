// config/passport.js

// load all the things we need
const LocalStrategy  = require('passport-local').Strategy;

// load up the user model
const User = require('../app/models/user');

const escapeRegex = require('../app/escapeRegex');
const { validatePassword } = require('../app/passwordRules');

// expose this function to our app using module.exports
module.exports = function(passport) {

    // =========================================================================
    // passport session setup ==================================================
    // =========================================================================
    // required for persistent login sessions
    // passport needs ability to serialize and unserialize users out of session

    // used to serialize the user for the session
    passport.serializeUser(function(user, done) {
        done(null, user.id);
    });

    // used to deserialize the user, on every request of a logged-in browser.
    // An account that was disabled (or deleted) since is logged out here:
    // false drops the login from the session.
    passport.deserializeUser(function(id, done) {
        User.findById(id).populate('member', 'username firstname lastname dateofbirth sex pictureLink').then(
            user => done(null, user && user.enabled ? user : false),
            err => done(err)
        );
    });

    // =========================================================================
    // LOCAL SIGNUP ============================================================
    // =========================================================================
    // we are using named strategies since we have one for login and one for signup
    // by default, if there was no name, it would just be called 'local'

    passport.use('local-signup', new LocalStrategy({
        // by default, local strategy uses username and password, we will override with email
        usernameField : 'email',
        passwordField : 'password',
        passReqToCallback : true // allows us to pass back the entire request to the callback
    },
    function(req, email, password, done) {
        email = email.toLowerCase().trim();

        User.findOne({ 'email' : new RegExp('^' + escapeRegex(email) + '$', 'i') }).then(async user => {
            // check to see if theres already a user with that email
            if (user) {
                req.flash('signupMessage', 'An account with this email already exists. Please use a different email or log in.');
                return false;
            }
            const passwordError = validatePassword(password);
            if (passwordError) {
                req.flash('signupMessage', passwordError);
                return false;
            }

            // if there is no user with that email
            // create the user
            const newUser = new User();
            // set the user's local credentials
            newUser.email = email;
            newUser.password = await newUser.generateHash(password);
            newUser.username = req.body.username;
            //default to user, disabled until admin approves
            newUser.role = "user";
            newUser.enabled = false;
            await newUser.save();
            return newUser;
        }).then(user => done(null, user), done); // a database error too gets an answer

    }));
	
	
	// =========================================================================
    // LOCAL LOGIN =============================================================
    // =========================================================================
    // we are using named strategies since we have one for login and one for signup
    // by default, if there was no name, it would just be called 'local'

    passport.use('local-login', new LocalStrategy({
        // by default, local strategy uses username and password, we will override with email
        usernameField : 'email',
        passwordField : 'password',
        passReqToCallback : true // allows us to pass back the entire request to the callback
    },
    function(req, email, password, done) { // callback with email and password from our form
        email = email.toLowerCase().trim();

        // find a user whose email is the same as the forms email
        // we are checking to see if the user trying to login already exists
        User.findOne({ 'email' : new RegExp('^' + escapeRegex(email) + '$', 'i') }).then(async user => {
            // if no user is found, or the password is wrong, the same message
            if (!user || !await user.validPassword(password)) {
                req.flash('loginMessage', 'Invalid email or password.');
                return false;
            }
            // if the account is not enabled
            if (!user.enabled) {
                req.flash('loginMessage', 'Your account is pending approval by an administrator.');
                return false;
            }
            // all is well, return successful user
            return user;
        }).then(user => done(null, user), done); // a database error too gets an answer

    }));

};


