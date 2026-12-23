// config/passport.js

// load all the things we need
var LocalStrategy  = require('passport-local').Strategy;

// load up the user model
var User = require('../app/models/user');

// Escapes regex special characters so a user-supplied string can be used
// safely inside a RegExp (avoids both broken matches and ReDoS-style injection).
function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// expose this function to our app using module.exports
module.exports = function(passport) {

    // =========================================================================
    // passport session setup ==================================================
    // =========================================================================
    // required for persistent login sessions
    // passport needs ability to serialize and unserialize users out of session

    // used to serialize the user for the session
    passport.serializeUser(function(user, done) {
        // console.log("serializing user",user);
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
        // asynchronous
        // User.findOne wont fire unless data is sent back
        process.nextTick(function() {

        // find a user whose email is the same as the forms email
        // we are checking to see if the user trying to login already exists
        try{
            User.findOne({ 'email' : new RegExp('^' + escapeRegex(email) + '$', 'i') }).then(async user => {

                // check to see if theres already a user with that email
                if (user) {
                    return done(null, false, req.flash('signupMessage', 'An account with this email already exists. Please use a different email or log in.'));
                } else {

                    // Validate password length
                    if (!password || password.length < 8) {
                        return done(null, false, req.flash('signupMessage', 'Password must be at least 8 characters long.'));
                    }
                    if (password.length > 64) {
                        return done(null, false, req.flash('signupMessage', 'Password must be no more than 64 characters long.'));
                    }

                    // if there is no user with that email
                    // create the user
                    var newUser = new User();
                    // set the user's local credentials
                    newUser.email = email;
                    newUser.password = await newUser.generateHash(password);
                    newUser.username = req.body.username;
                    // if we let users decide a role at signup
                    // if (req.body.role){
                    //     newUser.role = req.body.role;   
                    // }
                    //default to user, disabled until admin approves
                    newUser.role = "user";
                    newUser.enabled = false;
    
                    // save the user
                    try{
                        newUser.save().then(err => {                            
                            return done(null, newUser);
                        });
                    }catch(newUserSaveErr){
                        throw newUserSaveErr;
                    }
                    
                }
    
            });   
        }catch(err){
        // if there are any errors, return the error
            return done(err);
        }
         

        });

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
        try{
            User.findOne({ 'email' : new RegExp('^' + escapeRegex(email) + '$', 'i') }).then(async user =>{
                // if no user is found, return the message
                if (!user)
                    return done(null, false, req.flash('loginMessage', 'Invalid email or password.'));

                // if the user is found but the password is wrong
                if (!await user.validPassword(password))
                    return done(null, false, req.flash('loginMessage', 'Invalid email or password.'));

                // if the account is not enabled
                if (!user.enabled)
                    return done(null, false, req.flash('loginMessage', 'Your account is pending approval by an administrator.'));

                // all is well, return successful user
                return done(null, user);
            });
        }catch(err){
            // if there are any errors, return the error before anything else
            return done(err);
        }
        

	}));

};


