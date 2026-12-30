const mongoose = require('mongoose');
const bumpStamp = require('./stamp');
const raceSchema = require('./race').schema



// define the schema for our user model
const resultSchema = mongoose.Schema({
    time: Number,
    // The distance run, at a timed race only (app/timedRaces.js)
    miles: Number,
    meters: Number,
    ranking: {
        agerank: Number,
        agetotal: Number,
        genderrank: Number,
        gendertotal: Number,
        overallrank: Number,
        overalltotal: Number
    },
    members: [{
        _id: mongoose.Schema.ObjectId,
        firstname: String,
        lastname: String,
        username: String,
        sex: String,
        dateofbirth: Date
    }],
    race: raceSchema,
    legs:[{ //for multisport
        order:Number,
        legName:String,
        legType:String, //run,swim,bike
        time: Number,
        meters: Number,
        miles: Number,
        distanceName: String,
        isTransition:Boolean
    }],
    category: String,
    comments: String,
    resultlink: String,
    agegrade: Number,
    isRecordEligible: Boolean,
    is_accepted: Boolean,
    customOptions:[{
      name:String,
      value: mongoose.Schema.Types.Mixed,
      text:String,
      width:String,
      height:String
    }],
    achievements:[{
        name:String,
        text:String,
        value: mongoose.Schema.Types.Mixed        
      }],
    createdAt: Date,
    updatedAt: Date

});

// keep track of when results are updated and created
resultSchema.pre('save', function() {
    const date = Date.now();
    if (this.isNew) {
        this.createdAt = date;
    }
    this.updatedAt = date;
    this.updateCategory();
    // A result embedded in a member's personal bests is not a change to the results
    if (this.$isSubdocument) return;
    return this.updateSystemInfo('mcrrc', date);
});

//or deleted
resultSchema.post('deleteOne', function(doc) {
    const date = Date.now();
    if (this.isNew) {
        this.createdAt = date;
    }
    this.updatedAt = date;    
    return resultSchema.methods.updateSystemInfo('mcrrc', date);
}); 


//check category of result after a save
resultSchema.methods.updateCategory = function() {
    const membersLength = this.members.length;
    let isOpen = false;
    for (let i = 0; i < membersLength; i++) {
        if (getAddDateToDate(this.race.racedate, -40, 0, 0) < this.members[i].dateofbirth) {
            isOpen = true;
            break;
        }
    }
    if (isOpen) {
        this.category = "Open";
    } else {
        this.category = "Master";
    }
};

resultSchema.methods.updateSystemInfo = function (name, date) {
    return bumpStamp('resultUpdate', date);
};


function getAddDateToDate(date, years, months, days) {
    const resDate = new Date(date);
    resDate.setFullYear(resDate.getFullYear() + years, resDate.getMonth() + months, resDate.getDay() + days);
    return resDate;
}


// create the model for users and expose it to our app
module.exports = mongoose.model('Result', resultSchema);
