const mongoose = require('mongoose');

// define the schema for our raceType model
const racetypeSchema = mongoose.Schema({
    name: String,
    surface: String,
    meters: Number,
    miles: Number,
    isVariable: Boolean,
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
