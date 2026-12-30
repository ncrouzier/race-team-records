const mongoose = require('mongoose');

// define the schema for our raceType model
const racetypeSchema = mongoose.Schema({
    name: String,
    surface: String,
    meters: Number,
    miles: Number,
    isVariable: Boolean,
    // A timed race's (3 hours, 24 hours), in hundredths of a second: isVariable
    // too, as each result has its own distance (app/timedRaces.js)
    duration: Number,
    hasAgeGradedInfo: Boolean,
    createdAt: Date,
    updatedAt: Date

});

// keep track of when racetypes are updated and created
racetypeSchema.pre('save', function() {
    if (this.isNew) {
        this.createdAt = Date.now();
    }
    this.updatedAt = Date.now();
});

// create the model for raceType and expose it to our app
module.exports = mongoose.model('Racetype', racetypeSchema);
