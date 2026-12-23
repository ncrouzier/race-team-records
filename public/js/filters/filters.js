var app = angular.module('mcrrcApp');

app.filter('secondsToTimeStringLong', function () {
    return function (centisec) {
        var hours = Math.floor(centisec / 360000);
        var minutes = Math.floor(((centisec % 8640000) % 360000) / 6000);
        var seconds = Math.floor((((centisec % 8640000) % 360000) % 6000) / 100);
        var centiseconds = Math.floor((((centisec % 8640000) % 360000) % 6000) % 100);
        var timeString = '';
        if (hours > 0) timeString += (hours > 1) ? (hours + " hours ") : (hours + " hour ");
        if (minutes > 0) timeString += (minutes > 1) ? (minutes + " minutes ") : (minutes + " minute ");
        if (seconds >= 0) timeString += (seconds > 1) ? (seconds + " seconds ") : (seconds + " second ");
        return timeString;
    };
});


function secondsToTimeString(centisec) {
    var hours = Math.floor(centisec / 360000);
    var minutes = Math.floor(((centisec % 8640000) % 360000) / 6000);
    var seconds = Math.floor((((centisec % 8640000) % 360000) % 6000) / 100);
    var centiseconds = Math.floor((((centisec % 8640000) % 360000) % 6000) % 100);
    var timeString = '';

    if (hours === 0) {
        if (seconds < 10) seconds = "0" + seconds;
        if (centiseconds !== 0) {
            if (centiseconds < 10) centiseconds = "0" + centiseconds;
            return minutes + ":" + seconds + "." + centiseconds;
        } else {
            return minutes + ":" + seconds;
        }

    } else {
        if (minutes < 10) minutes = "0" + minutes;
        if (seconds < 10) seconds = "0" + seconds;
        if (centiseconds !== 0) {
            if (centiseconds < 10) centiseconds = "0" + centiseconds;
            return hours + ":" + minutes + ":" + seconds + "." + centiseconds;
        } else {
            return hours + ":" + minutes + ":" + seconds;
        }
    }
}

app.filter('secondsToTimeString', function () {
    return function (centisec) {
        var hours = Math.floor(centisec / 360000);
        var minutes = Math.floor(((centisec % 8640000) % 360000) / 6000);
        var seconds = Math.floor((((centisec % 8640000) % 360000) % 6000) / 100);
        var centiseconds = Math.floor((((centisec % 8640000) % 360000) % 6000) % 100);
        var timeString = '';

        if (hours === 0) {
            if (seconds < 10) seconds = "0" + seconds;
            if (centiseconds !== 0) {
                if (centiseconds < 10) centiseconds = "0" + centiseconds;
                return minutes + ":" + seconds + "." + centiseconds;
            } else {
                return minutes + ":" + seconds;
            }

        } else {
            if (minutes < 10) minutes = "0" + minutes;
            if (seconds < 10) seconds = "0" + seconds;
            if (centiseconds !== 0) {
                if (centiseconds < 10) centiseconds = "0" + centiseconds;
                return hours + ":" + minutes + ":" + seconds + "." + centiseconds;
            } else {
                return hours + ":" + minutes + ":" + seconds;
            }
        }

    };
});





app.filter('secondsToTimeDiff', function () {
    return function (centisec) {
        var hours = Math.floor(centisec / 360000);
        var minutes = Math.floor(((centisec % 8640000) % 360000) / 6000);
        var seconds = Math.floor((((centisec % 8640000) % 360000) % 6000) / 100);
        var centiseconds = Math.floor((((centisec % 8640000) % 360000) % 6000) % 100);
        var timeString = '';
        if (seconds < 10) seconds = "0" + seconds;

        if (hours === 0) {
            if (centiseconds !== 0) {
                if (centiseconds < 10) centiseconds = "0" + centiseconds;
                return minutes + ":" + seconds + "." + centiseconds;
            } else {
                return minutes + ":" + seconds;
            }
        } else {
            if (centiseconds !== 0) {
                if (centiseconds < 10) centiseconds = "0" + centiseconds;
                return hours + ":" + minutes + ":" + seconds + "." + centiseconds;
            } else {
                return hours + ":" + minutes + ":" + seconds;
            }
        }
    };
});


function resultToPace(result,race) {
    //round up!
    var seconds = Math.ceil(result.time / 100);
    if (!race) {
        distance = result.race.racetype.miles;
    } else {
        distance = race.racetype.miles;
    }

    var m = Math.floor((seconds / 60) / distance);

    var s = Math.round(((((seconds / 60) / distance) % 1) * 60));
    if (s === 60) {
        m = m + 1;
        s = 0;
    }

    if (s < 10) s = "0" + s;
    return m + ":" + s;
}

app.filter('resultToPace', function () {
    return function (result, race) {
        //round up!
        var seconds = Math.ceil(result.time / 100);
        if (!race) {
            distance = result.race.racetype.miles;
        } else {
            distance = race.racetype.miles;
        }


        var m = Math.floor((seconds / 60) / distance);

        var s = Math.round(((((seconds / 60) / distance) % 1) * 60));
        if (s === 60) {
            m = m + 1;
            s = 0;
        }

        if (s < 10) s = "0" + s;
        return m + ":" + s;
    };
});

app.filter('milesToPaceforAgegrade', function () {
    return function (miles,time) {
        //round up!
        var seconds = Math.floor(time / 100);
        var distance = miles;

        var m = Math.floor((seconds / 60) / distance);

        var s = Math.round(((((seconds / 60) / distance) % 1) * 60));
        if (s === 60) {
            m = m + 1;
            s = 0;
        }

        if (s < 10) s = "0" + s;
        return m + ":" + s;
    };
});

app.filter('timeToAgeGrade', function () {
    return function (time,timeStandard,percentage) {
        //round up!
        var timeInSeconds =  (time.hours ? time.hours*3600 :  0) + (time.minutes ? time.minutes*60 : 0) + (time.seconds ? time.seconds : 0);        
        if (timeInSeconds === 0) return "";
        return (timeStandard/timeInSeconds * 100).toFixed(2)+ (percentage ===true ? "%": "");
       
    };
});

app.filter('milesAndTimeToPace', function () {
    return function (miles,time) {
        //round up!
        var timeInSeconds =  (time.hours ? time.hours*3600 :  0) + (time.minutes ? time.minutes*60 : 0) + (time.seconds ? time.seconds : 0);    

        var distance = miles;
        
        var m = Math.floor((timeInSeconds / 60) / distance);

        var s = Math.round(((((timeInSeconds / 60) / distance) % 1) * 60));
        if (s === 60) {
            m = m + 1;
            s = 0;
        }

        if (s < 10) s = "0" + s;
        return m + ":" + s;
       
    };
});

app.filter('legToSwimPace', function () {
    return function (leg) {
        //round up!
        var seconds = Math.ceil(leg.time / 100);
        var distance = leg.meters;
        var hundreds = distance / 100;

        var secperhundreds = Math.floor(seconds / hundreds);

        var m = Math.floor((secperhundreds / 60));
        var s = Math.round(((secperhundreds % 60)));
        if (s === 60) {
            m = m + 1;
            s = 0;
        }

        if (s < 10) s = "0" + s;
        return m + ":" + s;
    };
});

app.filter('legToRunPace', function () {
    return function (leg) {
        //round up!
        var seconds = Math.ceil(leg.time / 100);
        var distance = leg.miles;

        var m = Math.floor((seconds / 60) / distance);
        var s = Math.round(((((seconds / 60) / distance) % 1) * 60));
        if (s === 60) { m = m + 1; s = 0; }

        if (s < 10) s = "0" + s;
        return m + ":" + s;
    };
});

app.filter('legToBikePace', function () {
    return function (leg) {
        //round up!
        var hours = leg.time / 360000;
        var distance = leg.miles;
        var mph = Math.floor(distance / hours);
        return mph;
    };
});

app.filter('resultToBikePace', function () {
    return function (result, raceinfo) {
        //round up!
        var hours = result.time / 360000;
        var distance;
        if (raceinfo) {
            distance = raceinfo.racetype.miles;
        } else {
            distance = result.race.racetype.miles;
        }
        var mph = Math.floor(distance / hours);
        return mph;
    };
});

app.filter('resultToSwimPace', function () {
    return function (result, raceinfo) {
        //round up!
        var seconds = Math.ceil(result.time / 100);
        var distance;
        if (raceinfo) {
            distance = raceinfo.racetype.meters;
        } else {
            distance = result.race.racetype.meters;
        }
        var hundreds = distance / 100;
        var secperhundreds = Math.floor(seconds / hundreds);

        var m = Math.floor((secperhundreds / 60));
        var s = Math.round(((secperhundreds % 60)));
        if (s === 60) {
            m = m + 1;
            s = 0;
        }

        if (s < 10) s = "0" + s;
        return m + ":" + s;
    };
});

app.filter('resultSportIcons', function () {
    return function (result,race) {
        var res = " ";
        if (result.race.isMultisport) {
            result.legs.forEach(function (leg) {
                if (leg.legType === 'swim') {
                    res += '<span class="hoverhand" title="swim (' + leg.distanceName + ')">🏊</span>';
                } else if (leg.legType === 'bike') {
                    res += '<span class="hoverhand" title="bike (' + leg.distanceName + ')">🚴</span>';
                } else if (leg.legType === 'run') {
                    res += '<span class="hoverhand" title="run (' + leg.distanceName + ')">🏃</span>';
                }
            });
        } else {
            if(result.race){
                if (result.race.racetype.name === 'Swim') {
                    res += '<span class="hoverhand" title="swim">🏊</span>';
                } else if (result.race.racetype.name === 'Cycling') {
                    res += '<span class="hoverhand" title="bike">🚴</span>';
                }
            }else if (race){
                if (race.racetype.name === 'Swim') {
                    res += '<span class="hoverhand" title="swim">🏊</span>';
                } else if (race.racetype.name === 'Cycling') {
                    res += '<span class="hoverhand" title="bike">🚴</span>';
                }
            }
            
        }

        return res;
    };
});

app.filter('raceinfoSportIcons', function () {
    return function (raceinfo) {
        var res = " ";
        // A race embedded in a result carries no results array of its own, so
        // this cannot assume one is there — use resultSportIcons when the legs
        // are on the result rather than on the race.
        if (raceinfo.isMultisport === true && raceinfo.results && raceinfo.results[0] && raceinfo.results[0].legs) {
            raceinfo.results[0].legs.forEach(function (leg) {
                if (leg.legType === 'swim') {
                    res += '<span class="hoverhand" title="swim (' + leg.distanceName + ')">🏊</span>';
                } else if (leg.legType === 'bike') {
                    res += '<span class="hoverhand" title="bike (' + leg.distanceName + ')">🚴</span>';
                } else if (leg.legType === 'run') {
                    res += '<span class="hoverhand" title="run (' + leg.distanceName + ')">🏃</span>';
                }
            });
        } else {
            if (raceinfo.racetype.name === 'Swim') {
                res += '<span class="hoverhand" title="swim">🏊</span>';
            } else if (raceinfo.racetype.name === 'Cycling') {
                res += '<span class="hoverhand" title="bike">🚴</span>';
            }
        }

        return res;
    };
});




app.filter('membersNamesFilter', function () {
    return function (members) {
        var res = "";
        members.forEach(function (member) {
            res += member.firstname + ' ' + member.lastname + ', ';

        });
        res = res.slice(0, -2);

        return res;
    };
});

function calculateAgeAtDate(birthday, date) {    
    // Parse dates consistently using UTC to avoid timezone issues
    var bd = new Date(birthday);
    var customDate = new Date(date);
    
    // Use UTC methods to avoid timezone complications
    var birthYear = bd.getUTCFullYear();
    var birthMonth = bd.getUTCMonth();
    var birthDay = bd.getUTCDate();
    
    var targetYear = customDate.getUTCFullYear();
    var targetMonth = customDate.getUTCMonth();
    var targetDay = customDate.getUTCDate();
    
    // Calculate age by comparing year, month, and day
    var age = targetYear - birthYear;
    
    // Adjust age if birthday hasn't occurred yet this year
    if (targetMonth < birthMonth || (targetMonth === birthMonth && targetDay < birthDay)) {
        age--;
    }
    return Math.max(0, age); // Ensure age is never negative
}

app.filter('memberAgeFilter', function () {
    return function (member) {
        var res = "";
        res = calculateAgeAtDate(member.dateofbirth, new Date());
        return res;
    };
});

// Total days a member has actually been on the team, summed across their
// membershipDates periods. Some members have gaps (lapsed and rejoined), so
// this can't just be "now - first start date" — periods are merged first so
// overlapping entries aren't double-counted and gaps between periods (lapses)
// simply aren't counted at all.
function calculateDaysOnTeam(membershipDates, asOfDate) {
    if (!membershipDates || !membershipDates.length) return 0;
    asOfDate = asOfDate ? new Date(asOfDate) : new Date();

    var periods = membershipDates
        .filter(function (p) { return p && p.start; })
        .map(function (p) {
            var start = new Date(p.start);
            var end = p.end ? new Date(p.end) : asOfDate;
            if (end > asOfDate) end = asOfDate;
            return { start: start, end: end };
        })
        .filter(function (p) { return p.end > p.start; })
        .sort(function (a, b) { return a.start - b.start; });

    if (!periods.length) return 0;

    var merged = [periods[0]];
    for (var i = 1; i < periods.length; i++) {
        var last = merged[merged.length - 1];
        var cur = periods[i];
        if (cur.start <= last.end) {
            if (cur.end > last.end) last.end = cur.end;
        } else {
            merged.push(cur);
        }
    }

    var totalMs = merged.reduce(function (sum, p) { return sum + (p.end - p.start); }, 0);
    return Math.round(totalMs / (1000 * 60 * 60 * 24));
}

app.filter('daysOnTeamFilter', function () {
    return function (member) {
        return calculateDaysOnTeam(member && member.membershipDates);
    };
});



app.filter('membersNamesWithAgeFilter', function () {
    
    return function (result, race) {
        var res = "";
        var members = result.members;
        if (race) {
            date = race.racedate;
        } else {
            date = result.race.racedate;
        }
        members.forEach(function (member) {
            res += member.firstname + ' ' + member.lastname + ' (' + calculateAgeAtDate(member.dateofbirth, date) + ') , ';

        });
        res = res.slice(0, -2);

        return res;
    };
});





// Options:
// wordwise (boolean) - if true, cut only by words bounds,
// max (integer) - max length of the text, cut to this number of chars,
// tail (string, default: ' …') - add this string to the input string if the string was cut.
app.filter('cut', function () {
    return function (value, wordwise, max, tail) {
        if (!value) return '';

        max = parseInt(max, 10);
        if (!max) return value;
        if (value.length <= max) return value;

        value = value.substr(0, max);
        if (wordwise) {
            var lastspace = value.lastIndexOf(' ');
            if (lastspace != -1) {
                value = value.substr(0, lastspace);
            }
        }
        return value + (tail || ' …');
    };
});


app.filter('propsFilter', function () {
    return function (items, props) {
        var out = [];

        if (angular.isArray(items)) {
            items.forEach(function (item) {
                var itemMatches = false;

                var keys = Object.keys(props);
                for (var i = 0; i < keys.length; i++) {
                    var prop = keys[i];
                    var text = props[prop].toLowerCase();
                    if (item[prop].toString().toLowerCase().indexOf(text) !== -1) {
                        itemMatches = true;
                        break;
                    }
                }

                if (itemMatches) {
                    out.push(item);
                }
            });
        } else {
            // Let the output be the input untouched
            out = items;
        }

        return out;
    };
});


app.filter('ageFilter', function () {
    function calculateAge(birthday) {
        var bd = new Date(birthday);
        var ageDifMs = Date.now() - bd.getTime();
        var ageDate = new Date(ageDifMs);
        return Math.abs(ageDate.getUTCFullYear() - 1970);
    }

    return function (birthdate) {
        return calculateAge(birthdate);
    };
});

app.filter('ageAtDateFilter', function () {

    return function (birthdate, date) {
        return calculateAgeAtDate(birthdate, date);
    };
});

app.filter('categoryFilter', function () {
    function calculateCategory(birthday) {
        var bd = new Date(birthday);
        var ageDifMs = Date.now() - bd.getTime();
        var ageDate = new Date(ageDifMs);
        var age = Math.abs(ageDate.getUTCFullYear() - 1970);
        return (age >= 40 ? "Master" : "Open");
    }

    return function (birthdate) {
        return calculateCategory(birthdate);
    };

});
// What to print where a member's sex is shown next to their category.
// Members who have told us their pronouns get those instead. Held here
// rather than inline in each template because the same header block is
// repeated across every member tab, and because this is the one place to
// change once `pronouns` becomes a field on the member record.
app.filter('memberGenderFilter', function () {
    var PRONOUNS = {
        'Adrian Spencer': 'He/Him'
    };

    return function (member) {
        if (!member) return '';
        var name = (member.firstname || '') + ' ' + (member.lastname || '');
        return PRONOUNS[name.trim()] || member.sex || '';
    };
});
app.filter('memberFilter', function () {
    return function (members, query) {
        var filtered = [];
        angular.forEach(members, function (member) {
            var name = member.firstname + ' ' + member.lastname;
            if (name.toLowerCase().indexOf(query.toLowerCase()) !== -1) {
                filtered.push(member);
            }
        });
        return filtered;
    };
});
app.filter('resultSuperFilter', function () {
    return function (results, query, racetype, race) {
        if (query || racetype) {
                       
            let filtered = [];
            // let jsonQuery;
            // if (isJson(query)) {
            //     jsonQuery = JSON.parse(query);
            // }
            angular.forEach(results, function (result) {
                var raceData;
                if (!result.race || race){
                    raceData = race;
                }else{
                    raceData = result.race;
                } 

                let raceTypeFound = false;
                if (racetype && raceData.racetype._id !== racetype._id) {
                    return;
                }
                // if (jsonQuery) {
                //     let allConditionsMet = true;
                    
                //     // Check country condition
                //     if (jsonQuery.country) {
                //         if (!raceData.location.country || jsonQuery.country.toLowerCase() !== raceData.location.country.toLowerCase()) {
                //             allConditionsMet = false;
                //         }
                //     }
                    
                //     // Check state condition
                //     if (jsonQuery.state && allConditionsMet) {
                //         if (!raceData.location.state || jsonQuery.state.toLowerCase() !== raceData.location.state.toLowerCase()) {
                //             allConditionsMet = false;
                //         }
                //     }
                    
                //     // Check racername condition (search in result members)
                //     if (jsonQuery.racername && allConditionsMet) {
                //         let memberFound = false;
                //         result.members.forEach(function (member) {
                //             let memberName = member.firstname + ' ' + member.lastname;
                //             if (memberName.toLowerCase() === jsonQuery.racername.toLowerCase()) {
                //                 memberFound = true;
                //             }
                //         });
                //         if (!memberFound) {
                //             allConditionsMet = false;
                //         }
                //     }
                    
                //     // Check year condition (race year)
                //     if (jsonQuery.year && allConditionsMet) {
                //         if (!raceData.racedate) {
                //             allConditionsMet = false;
                //         } else {
                //             const raceYear = new Date(raceData.racedate).getFullYear().toString();
                //             if (raceYear !== jsonQuery.year.toString()) {
                //                 allConditionsMet = false;
                //             }
                //         }
                //     }
                    
                //     // Check distance condition (racetype.name)
                //     if (jsonQuery.distance && allConditionsMet) {
                //         if (jsonQuery.distance.toLowerCase() === 'other'){
                //             let isOther = false;
                //             // Check for multiple members in this result
                //             if (result.members && result.members.length > 1) {
                //                 isOther = true;
                //             }
                //             // Check for variable distance or non-standard surface
                //             if (raceData.racetype.isVariable || (raceData.racetype.surface !== 'road' && raceData.racetype.surface !== 'track' && raceData.racetype.surface !== 'trail' && raceData.racetype.surface !== 'ultra')) {
                //                 isOther = true;
                //             }
                //             if (!isOther) {
                //                 allConditionsMet = false;
                //             }
                //         }else if (!raceData.racetype.name || raceData.racetype.name.toLowerCase() !== jsonQuery.distance.toLowerCase()) {
                //             allConditionsMet = false;
                //         }
                //     }
                    
                //     // Check racename condition (race name)
                //     if (jsonQuery.racename && allConditionsMet) {
                //         if (!raceData.racename || raceData.racename.toLowerCase() !== jsonQuery.racename.toLowerCase()) {
                //             allConditionsMet = false;
                //         }
                //     }
                    
                //     // Check ranking condition (overall or gender placement)
                //     if (jsonQuery.ranking && allConditionsMet) {
                //         let rankingFound = false;
                //         if(jsonQuery.racername ){
                //             result.members.forEach(function (member) {
                //                 let memberName = member.firstname + ' ' + member.lastname;
                //                 if (memberName.toLowerCase() === jsonQuery.racername.toLowerCase()) {
                //                     // Check if this racer has the specified ranking
                //                     if (result.ranking) {
                //                         if (result.ranking.overallrank === parseInt(jsonQuery.ranking) || result.ranking.genderrank === parseInt(jsonQuery.ranking)) {
                //                             rankingFound = true;
                //                         }
                //                     }
                //                 }
                //             });
                //         }else{
                //             if (result.ranking) {
                //                 if (result.ranking.overallrank === parseInt(jsonQuery.ranking) || result.ranking.genderrank === parseInt(jsonQuery.ranking)) {
                //                     rankingFound = true;
                //                 }
                //             }
                //         }
                       
                //         if (!rankingFound) {
                //             allConditionsMet = false;
                //         }
                //     }
                    
                //     // If all conditions are met, add the result
                //     if (allConditionsMet) {
                //         filtered.push(result);
                //         return;
                //     }
                // }

                if (query) {

                    //race name
                    if (raceData.racename.toLowerCase().indexOf(query.toLowerCase()) !== -1) {
                        filtered.push(result);
                        return;
                    }
                    //racetype
                    if (raceData.racetype.name.toLowerCase().indexOf(query.toLowerCase()) !== -1) {
                        filtered.push(result);
                        return;
                    }

                    //racetype surface
                    if (raceData.racetype.surface.toLowerCase().indexOf(query.toLowerCase()) !== -1) {
                        filtered.push(result);
                        return;
                    }
                    //member name
                    var foundname = false;
                    result.members.forEach(function (member) {
                        let name = member.firstname + ' ' + member.lastname + ', ';
                        if (!foundname && name.toLowerCase().indexOf(query.toLowerCase()) !== -1) {
                            filtered.push(result);
                            foundname = true;
                            return;
                        }
                    });
                    if (foundname) return;


                    //time
                    var time = secondsToTimeString(result.time);
                    if (time.toLowerCase().indexOf(query.toLowerCase()) === 0) {
                        filtered.push(result);
                        return;
                    }

                    //pace
                    var pace = resultToPace(result,raceData);
                    if (pace.toLowerCase().indexOf(query.toLowerCase()) !== -1) {
                        filtered.push(result);
                        return;
                    }
                } else {
                    if (racetype && raceData.racetype._id === racetype._id) {
                        filtered.push(result);
                        return;
                    }
                }
            });
            return filtered;
        } else {
            return results;
        }
    };
});

app.filter('raceResultSuperFilter', function () {
    return function (raceinfos, query, racetype) {
        if (query || racetype) {
            let filtered = [];
            let jsonQuery;
            if (isJson(query)) {
                jsonQuery = JSON.parse(query);
            }
            angular.forEach(raceinfos, function (race) {
                let raceTypeFound = false;
                if (racetype && race.racetype._id !== racetype._id) {
                    return;
                }
                if (jsonQuery) {
                    let allConditionsMet = true;
                    
                    // Check country condition
                    if (jsonQuery.country) {
                        if (!race.location.country || jsonQuery.country.toLowerCase() !== race.location.country.toLowerCase()) {
                            allConditionsMet = false;
                        }
                    }
                    
                    // Check state condition
                    if (jsonQuery.state && allConditionsMet) {
                        if (!race.location.state || jsonQuery.state.toLowerCase() !== race.location.state.toLowerCase()) {
                            allConditionsMet = false;
                        }
                    }
                    
                    // Check year condition (race year)
                    if (jsonQuery.year && allConditionsMet) {
                        if (!race.racedate) {
                            allConditionsMet = false;
                        } else {
                            const raceYear = new Date(race.racedate).getFullYear().toString();
                            if (raceYear !== jsonQuery.year.toString()) {
                                allConditionsMet = false;
                            }
                        }
                    }
                    
                    // Check distance condition (racetype.name)
                    if (jsonQuery.distance && allConditionsMet) {
                        if (jsonQuery.distance.toLowerCase() === 'other'){
                            let isOther = false;
                            // Check for any result with multiple members
                            if (race.results && race.results.some(function(result) { return result.members && result.members.length > 1; })) {
                                isOther = true;
                            }
                            // Check for variable distance or non-standard surface
                            if (race.racetype.isVariable || (race.racetype.surface !== 'road' && race.racetype.surface !== 'track' && race.racetype.surface !== 'trail' && race.racetype.surface !== 'ultra')) {
                                isOther = true;
                            }
                            if (!isOther) {
                                allConditionsMet = false;
                            }
                        } else if (!race.racetype.name || race.racetype.name.toLowerCase() !== jsonQuery.distance.toLowerCase()) {
                            allConditionsMet = false;
                        }
                    }
                    
                    // Check racename condition (race name)
                    if (jsonQuery.racename && allConditionsMet) {
                        if (!race.racename || race.racename.toLowerCase() !== jsonQuery.racename.toLowerCase()) {
                            allConditionsMet = false;
                        }
                    }
                    
                    // Check racername condition (search in result members)
                    if (jsonQuery.racername && allConditionsMet) {
                        let memberFound = false;
                        race.results.forEach(function (result) {
                            result.members.forEach(function (member) {
                                let memberName = member.firstname + ' ' + member.lastname;
                                if (memberName.toLowerCase() === jsonQuery.racername.toLowerCase()) {
                                    memberFound = true;
                                }
                            });
                        });
                        if (!memberFound) {
                            allConditionsMet = false;
                        }
                    }
                    
                    // Check ranking condition (overall or gender placement)
                    if (jsonQuery.ranking && allConditionsMet) {
                        let rankingFound = false;
                        race.results.forEach(function (result) {
                            // If racername is specified, only check that racer's ranking
                            if (jsonQuery.racername) {
                                result.members.forEach(function (member) {
                                    let memberName = member.firstname + ' ' + member.lastname;
                                    if (memberName.toLowerCase() === jsonQuery.racername.toLowerCase()) {
                                        // Check if this racer has the specified ranking
                                        if (result.ranking) {
                                            if (result.ranking.overallrank === parseInt(jsonQuery.ranking) || result.ranking.genderrank === parseInt(jsonQuery.ranking)) {
                                                rankingFound = true;
                                            }
                                        }
                                    }
                                });
                            } else {
                                // If no racername specified, check if any racer has the specified ranking
                                if (result.ranking) {
                                    if (result.ranking.overallrank === parseInt(jsonQuery.ranking) || result.ranking.genderrank === parseInt(jsonQuery.ranking)) {
                                        rankingFound = true;
                                    }
                                }
                            }
                        });
                        if (!rankingFound) {
                            allConditionsMet = false;
                        }
                    }
                    
                    // If all conditions are met, add the race
                    if (allConditionsMet) {
                        filtered.push(race);
                        return;
                    }
                }

                if (query) {

                    //race name
                    if (race.racename.toLowerCase().indexOf(query.toLowerCase()) !== -1) {
                        filtered.push(race);
                        return;
                    }
                    //racetype
                    if (race.racetype.name.toLowerCase().indexOf(query.toLowerCase()) !== -1) {
                        filtered.push(race);
                        return;
                    }

                    //racetype surface
                    if (race.racetype.surface.toLowerCase().indexOf(query.toLowerCase()) !== -1) {
                        filtered.push(race);
                        return;
                    }
                    //member name
                    var foundname = false;
                    race.results.forEach(function (result) {
                        result.members.forEach(function (member) {
                            let name = member.firstname + ' ' + member.lastname + ', ';
                            if (!foundname && name.toLowerCase().indexOf(query.toLowerCase()) !== -1) {
                                filtered.push(race);
                                foundname = true;
                                return;
                            }
                        });
                        if (foundname) return;

                        //time
                        var time = secondsToTimeString(result.time);
                        if (time.toLowerCase().indexOf(query.toLowerCase()) === 0) {
                            filtered.push(race);
                            return;
                        }

                        //pace
                        var pace = resultToPace(result,race);
                        if (pace.toLowerCase().indexOf(query.toLowerCase()) !== -1) {
                            filtered.push(race);
                            return;
                        }
                    });
                    


                    
                } else {
                    if (racetype && race.racetype._id === racetype._id) {
                        filtered.push(race);
                        return;
                    }
                }
            });
            return filtered;
        } else {
            return raceinfos;
        }
    };
});

app.filter('highlightignorespan', function () {
    function escapeRegexp(queryToEscape) {
        var esc = queryToEscape.replace(/([.?*+^$[\]\\(){}|-])/g, '\\$1');
        return esc + '(?![^<]*>)';
    }

    return function (matchItem, query) {
        var cleanedItem = matchItem.replace(new RegExp("(<([^>]+)>)", 'gi'), '');
        return query && matchItem ? matchItem.replace(new RegExp(escapeRegexp(query), 'gi'), '<span class="ui-select-highlight">$&</span>') : matchItem;
    };
});



app.filter('rankTooltip', function () {
    return function (ranking) {
        if (ranking) {
            var res = "";
            if (ranking.agerank) {
                res += '<span class="ranking-tooltip-cat">Age group rank: </span><span class="ranking-tooltip-rank">' + ordinal_suffix_of(ranking.agerank, true);
                if (ranking.agetotal) {
                    res += ' of ' + ranking.agetotal;
                }
                res += '</span><br>';
            }
            if (ranking.genderrank) {
                res += '<span class="ranking-tooltip-cat">Gender rank: </span><span class="ranking-tooltip-rank">' + ordinal_suffix_of(ranking.genderrank, true);
                if (ranking.gendertotal) {
                    res += ' of ' + ranking.gendertotal;
                }
                res += '</span><br>';
            }
            if (ranking.overallrank) {
                res += '<span class="ranking-tooltip-cat">Overall rank: </span><span class="ranking-tooltip-rank">' + ordinal_suffix_of(ranking.overallrank, true);
                if (ranking.overalltotal) {
                    res += ' of ' + ranking.overalltotal;
                }
                res += '</span>';
            }
            return res;
        }
    };
});

app.filter('rankTooltipOneLine', function () {
    return function (ranking) {
        if (ranking) {
            var res = "";
            if (ranking.agerank) {
                res += "Age group rank: " + ordinal_suffix_of(ranking.agerank, false);
                if (ranking.agetotal) {
                    res += " of " + ranking.agetotal;
                }
                res += ", ";
            }
            if (ranking.genderrank) {
                res += "Gender rank: " + ordinal_suffix_of(ranking.genderrank, false);
                if (ranking.gendertotal) {
                    res += " of " + ranking.gendertotal;
                }
                res += ", ";
            }
            if (ranking.overallrank) {
                res += "Overall rank: " + ordinal_suffix_of(ranking.overallrank, false);
                if (ranking.overalltotal) {
                    res += " of " + ranking.overalltotal;
                }
                res += ", ";
            }
            return res.slice(0, -2);
        }
    };
});

app.filter('rankTooltipTd', function () {
    return function (ranking) {
        if (ranking) {
            var res = '';
            if (ranking.agerank) {
                res += '<td style="text-align: center;"><span style="cursor:pointer;" title="out of ' + ranking.agetotal + '">' + inline_ordinal_suffix_of(ranking.agerank, true) + '</span></td>';
            } else {
                res += '<td></td>';
            }
            if (ranking.genderrank) {
                res += '<td style="text-align: center;"><span style="cursor:pointer;" title="out of ' + ranking.gendertotal + '">' + inline_ordinal_suffix_of(ranking.genderrank, true) + '</span></td>';
            } else {
                res += '<td></td>';
            }
            if (ranking.overallrank) {
                res += '<td style="text-align: center;"><span style="cursor:pointer;" title="out of ' + ranking.overalltotal + '">' + inline_ordinal_suffix_of(ranking.overallrank, true) + '</span></td>';
            } else {
                res += '<td></td>';
            }
            return res;
            // return res.slice(0, -2);
        } else {
            return '<td></td><td></td><td></td>';
        }
    };
});


function ordinal_suffix_of(i, withStyle) {
    var j = i % 10,
        k = i % 100;
    if (j == 1 && k != 11) {
        if (withStyle) {
            return i + '<span class="ordinal_suffix ordinal_suffix_st">st</span>';
        } else {
            return i + "st";
        }
    }
    if (j == 2 && k != 12) {
        if (withStyle) {
            return i + '<span class="ordinal_suffix ordinal_suffix_nd">nd</span>';
        } else {
            return i + "nd";
        }
    }
    if (j == 3 && k != 13) {
        if (withStyle) {
            return i + '<span class="ordinal_suffix ordinal_suffix_rd">rd</span>';
        } else {
            return i + "rd";
        }
    }
    if (withStyle) {
        return i + '<span class="ordinal_suffix ordinal_suffix_th">th</span>';
    } else {
        return i + "th";
    }
}

app.filter('inline_ordinal_suffix_of', ['$sce', function ($sce) {
    return function (i, withStyle, toptreeclass_) {
        if (i === undefined || i === null || i === "") {
            return "";
        }
        if (i > 3) {
            toptreeclass_ = '    ';
        }

        var j = i % 10,
            k = i % 100;
        if (j == 1 && k != 11) {
            if (withStyle) {
                return '<span class="' + toptreeclass_ + '">' + i + '<span style="font-style: italic;vertical-align: super;font-size: 0.6em;">st</span></span>';
            } else {
                return i + "st";
            }
        }
        if (j == 2 && k != 12) {
            if (withStyle) {
                return '<span class="' + toptreeclass_ + '">' + i + '<span style="font-style: italic;vertical-align: super;font-size: 0.6em;">nd</span></span>';
            } else {
                return i + "nd";
            }
        }
        if (j == 3 && k != 13) {
            if (withStyle) {
                return '<span class="' + toptreeclass_ + '">' + i + '<span style="font-style: italic;vertical-align: super;font-size: 0.6em;">rd</span></span>';
            } else {
                return i + "rd";
            }
        }
        if (withStyle) {
            return '<span class="' + toptreeclass_ + '">' + i + '<span style="font-style: italic;vertical-align: super;font-size: 0.6em;">th</span></span>';
        } else {
            return i + "th";
        }
    };
}]);


function inline_ordinal_suffix_of(i, withStyle) {
    var j = i % 10,
        k = i % 100;
    if (j == 1 && k != 11) {
        if (withStyle) {
            return i + '<span style="font-style: italic;vertical-align: super;font-size: 0.6em;">st</span>';
        } else {
            return i + "st";
        }
    }
    if (j == 2 && k != 12) {
        if (withStyle) {
            return i + '<span style="font-style: italic;vertical-align: super;font-size: 0.6em;">nd</span>';
        } else {
            return i + "nd";
        }
    }
    if (j == 3 && k != 13) {
        if (withStyle) {
            return i + '<span style="font-style: italic;vertical-align: super;font-size: 0.6em;">rd</span>';
        } else {
            return i + "rd";
        }
    }
    if (withStyle) {
        return i + '<span style="font-style: italic;vertical-align: super;font-size: 0.6em;">th</span>';
    } else {
        return i + "th";
    }
}

// Text for a page's HTML built by hand (a race name can come from the public
// submission form)
function escapeHtml(text) {
    return String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function isJson(variable) {
    try {
        JSON.parse(variable);
        return true;
    } catch (e) {
        return false;
    }
}

app.filter('sortMembers', function () {
    return function (items, type, reverseSort) {
        var sorted = [];
        if (items !== undefined && Array.isArray(items)) {
            items.forEach(function (i) {
                sorted.push(i);
            });
            if (type === "firstname") {
                sorted.sort(function (a, b) {
                    var nameA = a.firstname.toUpperCase(); // ignore upper and lowercase
                    var nameB = b.firstname.toUpperCase(); // ignore upper and lowercase
                    if (nameA < nameB) {
                        return 1;
                    }
                    if (nameA > nameB) {
                        return -1;
                    }
                    return 0;
                });
            } else if (type === "age" || type === "dateofbirth") {
                sorted.sort(function (a, b) {
                    var dateA = new Date(a.dateofbirth); // ignore upper and lowercase
                    var dateB = new Date(b.dateofbirth); // ignore upper and lowercase
                    if (dateA < dateB) {
                        return -1;
                    }
                    if (dateA > dateB) {
                        return 1;
                    }
                    return 0;
                });
            } else if (type === "status") {
                sorted.sort(function (a, b) {
                    var nameA = a.memberStatus.toUpperCase(); // ignore upper and lowercase
                    var nameB = b.memberStatus.toUpperCase(); // ignore upper and lowercase
                    if (nameA < nameB) {
                        return 1;
                    }
                    if (nameA > nameB) {
                        return -1;
                    }
                    return 0;
                });
            } else if (type === "daysonteam") {
                sorted.sort(function (a, b) {
                    var daysA = calculateDaysOnTeam(a.membershipDates);
                    var daysB = calculateDaysOnTeam(b.membershipDates);
                    if (daysA < daysB) {
                        return 1;
                    }
                    if (daysA > daysB) {
                        return -1;
                    }
                    return 0;
                });
            } else if (type === "numberofraces") {
                sorted.sort(function (a, b) {
                    if (a.numberofraces < b.numberofraces) {
                        return 1;
                    }
                    if (a.numberofraces > b.numberofraces) {
                        return -1;
                    }
                    return 0;
                });
            } else if (type === "maxage") {
                sorted.sort(function (a, b) {
                    if (a.max < b.max) {
                        return 1;
                    }
                    if (a.max > b.max) {
                        return -1;
                    }
                    return 0;
                });
            } else {
                return sorted;
            }

        }
        if (!reverseSort) {
            return Array.prototype.reverse.call(sorted);
        } else {
            return sorted;
        }

    };
});

app.filter("sanitize", ['$sce', function ($sce) {
    return function (htmlCode) {
        return $sce.trustAsHtml(htmlCode);
    };
}]);

app.filter('unsafe', function ($sce) {
    return $sce.trustAsHtml;
});

app.filter('pbFilter', function () {
    return function (personalBests, surface) {
        return personalBests.filter(function (pb) {
            return pb.surface === surface;
        });
    };
});

function racenameToDistance(name) {
    var distanceConversions = {
        '60m': {name: '60m', meters: 60, miles: 0.0373 },
        '100m': {name: '100m', meters: 100, miles: 0.0621 },
        '200m': {name: '200m', meters: 200, miles: 0.1243 },
        '400m': {name: '400m',meters: 400, miles: 0.2485 },
        '800m': {name: '800m',meters: 800, miles: 0.4971 },
        '1000m': {name: '1000m', meters: 1000, miles: 0.6214 },
        '1500m': {name: '1500m', meters: 1500, miles: 0.9321 },
        '1 mile': {name: '1 mile', meters: 1609.34, miles: 1 },
        '3000m': {name: '3000m', meters: 3000, miles: 1.864 },
        '5000m': {name: '5000m', meters: 5000, miles: 3.107 },
        '5k': {name: '5K', meters: 5000, miles: 3.107 },
        '6k': {name: '6K', meters: 6000, miles: 3.731 },
        '4 miles': {name: '4 miles', meters: 6437.38, miles: 4 },
        '8k': {name: '8K', meters: 8000, miles: 4.97097},
        '5 miles': {name: '5 miles', meters: 8046.7, miles: 5 },
        '10k': {name: '10K', meters: 10000, miles: 6.214 },
        '7 miles': {name: '7 miles', meters:  12093.4, miles: 7 },
        '10000m': {name: '10,000m', meters: 10000, miles: 6.214 },
        '10 miles': {name: '10 miles', meters: 16093.4, miles: 10 },
        '12k': {name: '12K', meters: 12000, miles: 7.457 },
        '15k': {name: '15K', meters: 15000, miles: 9.321 },
        '20k': {name: '20K', meters: 20000, miles: 12.427 },
        '25k': {name: '25K', meters: 25000, miles: 15.534 },
        '30k': {name: '30K', meters: 30000, miles: 18.641 },
        'half marathon': {name: 'Half Marathon', meters: 21097.5, miles: 13.1 },
        'marathon': {name: 'Marathon', meters: 42195, miles: 26.2 },
        '50k': {name: '50K', meters: 50000, miles: 31.07 },
        '50 miles': {name: '50 miles', meters: 80467, miles: 50 },
        '100k': {name: '100K', meters: 100000, miles: 62.14 },
        '150k': {name: '150K', meters: 150000, miles: 93.21 },
        '100 miles': {name: '100 miles', meters: 160934, miles: 100 },
        '200k': {name: '200K', meters: 200000, miles: 124.27 }

    };
    return distanceConversions[name];
}

app.filter('racenameToDistance', function () {
    
    return function (name) {
        return racenameToDistance(name) || 0;

    };
});


app.filter('addOrdinalSuffix', function () {
    return function (number) {
    if (number % 100 >= 11 && number % 100 <= 13) {
        return number + "th";
    }

    switch (number % 10) {
        case 1:
            return number + "st";
        case 2:
            return number + "nd";
        case 3:
            return number + "rd";
        default:
            return number + "th";
    }
    };
});

app.filter('stripTags', function () {
    return function (input) {
        if (!input) return '';
        return String(input).replace(/<[^>]+>/g, '');
    };
});

// Formats a date in America/New_York (DC-area) time, DST-aware. AngularJS's
// built-in `date` filter only accepts fixed UTC offsets, which is wrong half
// the year — Intl.DateTimeFormat handles the EST/EDT switch correctly.
app.filter('etDate', function () {
    return function (input) {
        if (!input) return '';
        var d = new Date(input);
        if (isNaN(d.getTime())) return '';
        return new Intl.DateTimeFormat('en-US', {
            month: 'short', day: 'numeric', year: 'numeric',
            hour: 'numeric', minute: '2-digit',
            timeZone: 'America/New_York', timeZoneName: 'short'
        }).format(d);
    };
});

// The year an achievement was earned, from its text
// ("Runner of the Year Open Female 2017" -> "2017"); '' when there is none.
app.filter('achievementYear', function () {
    return function (text) {
        var years = String(text || '').match(/\b(19|20)\d{2}\b/g);
        return years ? years[years.length - 1] : '';
    };
});
