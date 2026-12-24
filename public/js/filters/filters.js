var app = angular.module('mcrrcApp');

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

app.filter("sanitize", ['$sce', function ($sce) {
    return function (htmlCode) {
        return $sce.trustAsHtml(htmlCode);
    };
}]);

app.filter('unsafe', function ($sce) {
    return $sce.trustAsHtml;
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
