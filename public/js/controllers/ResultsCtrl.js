angular.module('mcrrcApp.results').controller('ResultModalInstanceController', ['$scope', '$uibModalInstance', '$filter', '$http', 'editmode', 'result', 'MembersService', 'ResultsService', 'localStorageService','UtilsService','$timeout', 'onResultCreated', 'correctionRequest', 'submission', function($scope, $uibModalInstance, $filter, $http, editmode, result, MembersService, ResultsService, localStorageService,UtilsService,$timeout, onResultCreated, correctionRequest, submission) {
    // A member's correction request this edit was opened from, shown above
    // the form for reference (views/templates/correctionReference.html)
    $scope.correctionRequest = correctionRequest;
    // Or a runner's submission this new result is filled in from
    // (views/templates/submissionReference.html): { submission, race, addPhotoLink }
    $scope.submissionRef = submission;

    
    $scope.isOlderDateCheck = function(date){       
        if (date !== undefined && date !== null){
            var today = new Date();
            var oldDate = new Date().setDate(today.getDate() - 30); 
            var raceDate = new Date(date);
            return raceDate < oldDate;
        }
    };

    var deleteIdFromSubdocs = function (obj, isRoot) {
      for (var key in obj) {
          if (isRoot === false && key === "_id") {
              delete obj[key];
          } else if (typeof obj[key] === "object") {
              deleteIdFromSubdocs(obj[key], false);
          }
      }
      return obj;
    };

    $scope.autoconvert = true;
    MembersService.getMembers({
        sort: 'memberStatus firstname',
        select: '-bio -personalBests -teamRequirementStats'
    }).then(function(members) {
        $scope.membersList = members;

        // The runner the submission names, as the list's entry
        var runner = submission && submission.submission.member;
        if (runner && runner._id) {
            var picked = members.find(function(m) { return m._id === runner._id; });
            if (picked) $scope.formData.members[0] = picked;
        }
    });

    ResultsService.getRaceTypes({
        sort: 'meters'
    }).then(function(racetypes) {
        $scope.racetypesList = racetypes;

        racetypes.forEach(function(r) {
            if (r.name === 'Multisport'){//this needs to be added to racetypes
                $scope.multisportRacetype = r;
            }
        });

        // The submission's distance, as the list's entry. Not when joining a
        // race already on the site: its own copy may hold a variable distance.
        var racetype = submission && !submission.race && $scope.formData.race.racetype;
        if (racetype && racetype._id) {
            var listed = racetypes.find(function(r) { return r._id === racetype._id; });
            if (listed) $scope.formData.race.racetype = listed;
        }
    });

    $scope.sportList = ['swim','bike','run'];
    $scope.states = UtilsService.states;
    $scope.countries = UtilsService.countries;





    // make sure dates are always UTC
    // $scope.$watch('formData.race.racedate ', function(date) {
    //   if($scope.formData.race !== undefined){
    //     $scope.formData.race.racedate = $filter('date')($scope.formData.race.racedate, 'yyyy-MM-dd', 'UTC');
    //   }
    // });

    $scope.$watch('formData.race.location.country', function(country) {
      if($scope.formData.race !== undefined && country !== 'USA'){
        $scope.formData.race.location.state = null;
      }
    });


    if (editmode){
      if (result) {
          $scope.editmode = true;

          $scope.formData = result;

          $scope.formData.race.racedate = new Date($scope.formData.race.racedate);
          if ($scope.formData.race.location === undefined){ $scope.formData.race.location = {};}

          $scope.nbOfMembers = result.members.length;
          $scope.time = {};

          $scope.time.hours = Math.floor($scope.formData.time / 360000);
          $scope.time.minutes = Math.floor((($scope.formData.time % 8640000) % 360000) / 6000);
          $scope.time.seconds = Math.floor(((($scope.formData.time % 8640000) % 360000) % 6000) / 100);
          $scope.time.centiseconds = Math.floor(((($scope.formData.time % 8640000) % 360000) % 6000) % 100);

          if( $scope.formData.legs !== null && $scope.formData.legs !== undefined){
              $scope.formData.legs.forEach(function(l) {
                  l.timeExp = {};
                  l.timeExp.hours = Math.floor(l.time / 360000);
                  l.timeExp.minutes = Math.floor(((l.time % 8640000) % 360000) / 6000);
                  l.timeExp.seconds = Math.floor((((l.time % 8640000) % 360000) % 6000) / 100);
                  l.timeExp.centiseconds = Math.floor((((l.time % 8640000) % 360000) % 6000) % 100);
              });
          }

          if (result.customOptions !== undefined){
            $scope.formData.customOptions = deleteIdFromSubdocs(result.customOptions, true);
            // Convert values to valueString for display
            $scope.formData.customOptions.forEach(function(option) {
              if (option.value !== undefined && option.value !== null) {
                if (typeof option.value === 'object') {
                  option.valueString = JSON.stringify(option.value);
                } else {
                  option.valueString = String(option.value);
                }
              } else {
                option.valueString = '';
              }
            });
          }
          if (!$scope.formData.customOptions) {
            $scope.formData.customOptions = [];
          }
          if ($scope.formData.isRecordEligible === false || $scope.formData.customOptions.length > 0){
            $scope.showMore = true;
          }

      }else{}
    }else{        
      //new result
      $scope.editmode = false;
      if (submission){ //from a runner's submission (ResultSubmissions rules)
        var values = window.ResultSubmissions.formValues(submission.submission, submission.race);
        $scope.formData = {
          isRecordEligible: true,
          race: values.race,
          resultlink: values.resultlink,
          comments: values.comments,
          ranking: values.ranking,
          members: [{}],
          customOptions: []
        };
        if (!$scope.formData.race.location.country) {
          $scope.formData.race.location.country = 'USA';
        }
        $scope.nbOfMembers = 1;
        $scope.time = values.time;
      } else if (result){ //duplicated result
        const originalResult = JSON.parse(JSON.stringify(result));   
        $scope.formData = {};
        $scope.formData.isRecordEligible = originalResult.isRecordEligible;        
        $scope.formData.race = originalResult.race;
        $scope.formData.race.location.country = originalResult.race.location.country;
        $scope.formData.race.location.state = originalResult.race.location.state;
        $scope.formData.race.racedate = new Date(originalResult.race.racedate);
        $scope.formData.race.order = originalResult.race.order;
        // The rest of the race's shared details: same results page, same field
        $scope.formData.resultlink = originalResult.resultlink;
        $scope.formData.ranking = {};
        if (originalResult.ranking && originalResult.ranking.overalltotal) {
            $scope.formData.ranking.overalltotal = originalResult.ranking.overalltotal;
        }
        $scope.formData.members = [];
        $scope.formData.members[0] = {};        
        $scope.nbOfMembers = 1;
        $scope.formData.legs = originalResult.legs;   
        if( $scope.formData.legs !== null && $scope.formData.legs !== undefined){
            //we clear all the leg times for the new race
            $scope.formData.legs.forEach(function(l) {
                l.timeExp = {};              
            });
        }     
        $scope.time = {};
        $scope.formData.customOptions = [];
        if ($scope.formData.isRecordEligible === false){
            $scope.showMore = true;
        }
      }else{
        
        $scope.formData = {};
        $scope.formData.isRecordEligible = true;
        if(localStorageService.get('race') !== null){
            $scope.formData.race = localStorageService.get('race');
            $scope.formData.race.racedate = new Date($scope.formData.race.racedate);
        }else{
            $scope.formData.race = {};
            // $scope.formData.race.racedate = new Date($filter('date')(new Date().setHours(0,0,0,0), 'yyyy-MM-dd', 'UTC'));
            $scope.formData.race.racedate = new Date(Date.UTC(new Date().getFullYear(),new Date().getMonth(),new Date().getDate(),0,0,0,0));
        }



        $scope.formData.race.location = {};
        if (localStorageService.get('country') !== null){
          $scope.formData.race.location.country=localStorageService.get('country');
        }else{
          //default country
          $scope.formData.race.location.country="USA";
        }
        if(localStorageService.get('state') !== null){
          $scope.formData.race.location.state=localStorageService.get('state');
        }else{
          // default state
          $scope.formData.race.location.state="MD";
        }


        $scope.formData.resultlink = localStorageService.get('resultLink');
        $scope.formData.ranking = {};
        $scope.formData.ranking.agetotal = localStorageService.get('agetotal');
        $scope.formData.ranking.gendertotal = localStorageService.get('gendertotal');
        $scope.formData.ranking.overalltotal = localStorageService.get('overalltotal');


        $scope.formData.members = [];
        $scope.formData.members[0] = {};
        $scope.nbOfMembers = 1;
        $scope.time = {};
        $scope.formData.customOptions = [];


        //Multisports
        if ($scope.formData.race.isMultisport){            
            $scope.formData.legs = [];
            $scope.formData.legs[0] = {};
            $scope.formData.legs = localStorageService.get('legs');
            if( $scope.formData.legs !== null && $scope.formData.legs !== undefined){
                //we clear all the leg times for the new race
                $scope.formData.legs.forEach(function(l) {
                    l.timeExp = {};              
                });
            }     
        }
      }


    }




    $scope.addResult = function(addAnother) {
        if ($scope.time.hours === null || $scope.time.hours === undefined || $scope.time.hours === "") $scope.time.hours = 0;
        if ($scope.time.minutes === null || $scope.time.minutes === undefined || $scope.time.minutes === "") $scope.time.minutes = 0;
        if ($scope.time.seconds === null || $scope.time.seconds === undefined || $scope.time.seconds === "") $scope.time.seconds = 0;
        if ($scope.time.centiseconds === null || $scope.time.centiseconds === undefined || $scope.time.centiseconds === "") $scope.time.centiseconds = 0;

        $scope.formData.time = $scope.time.hours * 360000 + $scope.time.minutes * 6000 + $scope.time.seconds * 100 + $scope.time.centiseconds;

        var r = $scope.formData.ranking;
        if ((r === null || r === undefined || r === "") || (r.agerank === null || r.agerank === undefined || r.agerank === "") && (r.agetotal === null || r.agetotal === undefined || r.agetotal === "") && (r.genderrank === null || r.genderrank === undefined || r.genderrank === "") && (r.gendertotal === null || r.gendertotal === undefined || r.gendertotal === "") && (r.overallrank === null || r.overallrank === undefined || r.overallrank === "") && (r.overalltotal === null || r.overalltotal === undefined || r.overalltotal === "")) {
            $scope.formData.ranking = {};
        }

        var members = $.map($scope.formData.members, function(value, index) {
            return [value];
        });

        if( $scope.formData.legs !== null && $scope.formData.legs !== undefined){
            $scope.formData.legs.forEach(function(l,i) {
                l.order = i;
                if (l.timeExp === undefined){l.timeExp ={};}
                if (l.timeExp.hours === null || l.timeExp.hours === undefined || l.timeExp.hours === "") l.timeExp.hours = 0;
                if (l.timeExp.minutes === null || l.timeExp.minutes === undefined || l.timeExp.minutes === "") l.timeExp.minutes = 0;
                if (l.timeExp.seconds === null || l.timeExp.seconds === undefined || l.timeExp.seconds === "") l.timeExp.seconds = 0;
                if (l.timeExp.centiseconds === null || l.timeExp.centiseconds === undefined || l.timeExp.centiseconds === "") l.timeExp.centiseconds = 0;
                l.time = l.timeExp.hours * 360000 + l.timeExp.minutes * 6000 + l.timeExp.seconds * 100 + l.timeExp.centiseconds;
            });
        }



        //save race related info for futur addition
        localStorageService.set('race', $scope.formData.race);
        localStorageService.set('resultLink', $scope.formData.resultlink);
        localStorageService.set('agetotal', $scope.formData.ranking.agetotal);
        localStorageService.set('gendertotal', $scope.formData.ranking.gendertotal);
        localStorageService.set('overalltotal', $scope.formData.ranking.overalltotal);
        localStorageService.set('country',$scope.formData.race.location.country);
        localStorageService.set('state',$scope.formData.race.location.state);
        localStorageService.set('legs', $scope.formData.legs);


        if ($scope.formData.race.isMultisport === undefined){
            $scope.formData.race.isMultisport = false;
        }

        if (!$scope.formData.race.isMultisport && $scope.formData.race.racetype.isVariable === false){
            $scope.formData.race.distanceName = undefined;
        }

        if ($scope.formData.race.racetype.surface === 'multiple'){
            $scope.formData.race.racetype.meters = 0;
            $scope.formData.race.racetype.miles = 0;
        }


        if ($scope.formData.customOptions) {
          $scope.formData.customOptions.forEach(function(option, index) {
            $scope.updateResultCustomOptionValue(index);
          });
        }

        checkThen(function () {
        $scope.isSaving = true;
        ResultsService.createResult($scope.formData).then(function(savedResult) {
            if (!savedResult) return; // Or handle error

            if (addAnother) {
                if (onResultCreated) {
                    onResultCreated(savedResult);
                }
                // Clear form for next entry
                $scope.formData.members = [{}];
                $scope.time = {};
                $scope.formData.ranking.agerank = null;
                $scope.formData.ranking.genderrank = null;
                $scope.formData.ranking.overallrank = null;
                $scope.formData.comments = undefined;
            } else {
                $uibModalInstance.close(savedResult);
            }
        }).finally(function() {
            $scope.isSaving = false;
        });
        });
    };

    $scope.clearForm = function() {
        $scope.formData = {};
        $scope.formData.members = [{}];
        $scope.formData.isRecordEligible = true;
        $scope.nbOfMembers = 1;
        
        localStorageService.remove('race');
        localStorageService.remove('resultLink');
        localStorageService.remove('agetotal');
        localStorageService.remove('gendertotal');
        localStorageService.remove('overalltotal');
        localStorageService.remove('legs');
    };

    $scope.editResult = function() {
        if ($scope.time.hours === null || $scope.time.hours === undefined || $scope.time.hours === "") $scope.time.hours = 0;
        if ($scope.time.minutes === null || $scope.time.minutes === undefined || $scope.time.minutes === "") $scope.time.minutes = 0;
        if ($scope.time.seconds === null || $scope.time.seconds === undefined || $scope.time.seconds === "") $scope.time.seconds = 0;
        if ($scope.time.centiseconds === null || $scope.time.centiseconds === undefined || $scope.time.centiseconds === "") $scope.time.centiseconds = 0;

        $scope.formData.time = $scope.time.hours * 360000 + $scope.time.minutes * 6000 + $scope.time.seconds * 100 + $scope.time.centiseconds;
        var r = $scope.formData.ranking;
        if ((r === null || r === undefined || r === "") || (r.agerank === null || r.agerank === undefined || r.agerank === "") && (r.agetotal === null || r.agetotal === undefined || r.agetotal === "") && (r.genderrank === null || r.genderrank === undefined || r.genderrank === "") && (r.gendertotal === null || r.gendertotal === undefined || r.gendertotal === "") && (r.overallrank === null || r.overallrank === undefined || r.overallrank === "") && (r.overalltotal === null || r.overalltotal === undefined || r.overalltotal === "")) {
            $scope.formData.ranking = undefined;
        }

        if( $scope.formData.legs !== null && $scope.formData.legs !== undefined){
            $scope.formData.legs.forEach(function(l,i) {
                l.order = i;
                if (l.timeExp === undefined){l.timeExp ={};}
                if (l.timeExp.hours === null || l.timeExp.hours === undefined || l.timeExp.hours === "") l.timeExp.hours = 0;
                if (l.timeExp.minutes === null || l.timeExp.minutes === undefined || l.timeExp.minutes === "") l.timeExp.minutes = 0;
                if (l.timeExp.seconds === null || l.timeExp.seconds === undefined || l.timeExp.seconds === "") l.timeExp.seconds = 0;
                if (l.timeExp.centiseconds === null || l.timeExp.centiseconds === undefined || l.timeExp.centiseconds === "") l.timeExp.centiseconds = 0;
                l.time = l.timeExp.hours * 360000 + l.timeExp.minutes * 6000 + l.timeExp.seconds * 100 + l.timeExp.centiseconds;
            });
        }
        if ($scope.formData.race.isMultisport === undefined){
            $scope.formData.race.isMultisport = false;
        }

        if (!$scope.formData.race.isMultisport && $scope.formData.race.racetype.isVariable === false){
            $scope.formData.race.distanceName = undefined;
        }

        if ($scope.formData.race.racetype.surface === 'multiple'){
            $scope.formData.race.racetype.meters = 0;
            $scope.formData.race.racetype.miles = 0;
        }

        if ($scope.formData.customOptions) {
          $scope.formData.customOptions.forEach(function(option, index) {
            $scope.updateResultCustomOptionValue(index);
          });
        }

        checkThen(function () {
        $scope.isSaving = true;
        ResultsService.editResult($scope.formData).then(function(savedResult) {
            // A failed save has already said so (ResultsService); the form
            // stays open with what was typed, to try again
            if (savedResult) $uibModalInstance.close(savedResult);
        }).finally(function() {
            $scope.isSaving = false;
        });
        });
    };

    // =====================================
    // CHECKS BEFORE SAVING (app/resultChecks.js): obvious mistakes in the
    // time, places, dates, race or runners. Warnings, never a block: they
    // show above the buttons, and "Save anyway" saves what was checked. Any
    // change to the form checks again on the next save.
    $scope.checks = null;   // { warnings, signature, save }

    // The time as typed (the form adds it up only when saving)
    function typedTime() {
        var t = $scope.time || {};
        var n = function (v) { return Number(v) || 0; };
        return n(t.hours) * 360000 + n(t.minutes) * 6000 + n(t.seconds) * 100 + n(t.centiseconds);
    }

    function checkPayload() {
        var f = $scope.formData;
        return {
            resultId: $scope.editmode ? f._id : null,
            // The series picked (or None): the editions the checks compare with
            seriesChoice: f.seriesChoice || null,
            result: {
                race: f.race,
                members: (f.members || []).filter(function (m) { return m && m._id; }).map(function (m) { return { _id: m._id }; }),
                time: typedTime(),
                ranking: f.ranking,
                legs: f.legs
            }
        };
    }

    function checkThen(save) {
        var payload = checkPayload();
        var signature = angular.toJson(payload);
        if ($scope.checks && $scope.checks.signature === signature && $scope.checks.acknowledged) {
            return save();
        }
        $scope.isChecking = true;
        $http.post('/api/results/checks', payload).then(function (res) {
            var warnings = (res.data && res.data.warnings) || [];
            if (!warnings.length) {
                $scope.checks = null;
                return save();
            }
            $scope.checks = { warnings: warnings, signature: signature, save: save };
        }, function () {
            // The checks are a help: when they fail, saving goes ahead
            $scope.checks = null;
            save();
        }).finally(function () {
            $scope.isChecking = false;
        });
    }

    $scope.saveAnyway = function () {
        if (!$scope.checks) return;
        $scope.checks.acknowledged = true;
        $scope.checks.save();
    };

    $scope.checksStale = function () {
        return !!$scope.checks && angular.toJson(checkPayload()) !== $scope.checks.signature;
    };

    // A race of this name and date already on the site: take its details,
    // so the result joins it instead of making a near copy
    $scope.useRace = function (race) {
        var r = $scope.formData.race;
        r.racename = race.racename;
        r.racedate = new Date(race.racedate);
        r.location = { country: race.location && race.location.country, state: race.location && race.location.state };
        var listed = ($scope.racetypesList || []).find(function (rt) { return race.racetype && rt._id === race.racetype._id; });
        r.racetype = race.racetype && race.racetype.isVariable ? race.racetype : (listed || race.racetype);
        r.distanceName = race.distanceName;
        r.isMultisport = !!race.isMultisport;
        r.order = race.order;
        $scope.checks = null;
    };

    // Custom options management for result modal
    $scope.addResultCustomOption = function() {
        if (!$scope.formData.customOptions) {
            $scope.formData.customOptions = [];
        }
        $scope.formData.customOptions.push({
            name: '',
            text: '',
            value: '',
            valueString: ''
        });
    };

    $scope.removeResultCustomOption = function(index) {
        $scope.formData.customOptions.splice(index, 1);
    };

    $scope.updateResultCustomOptionValue = function(index) {
        var option = $scope.formData.customOptions[index];
        try {
            if (option.valueString && option.valueString.trim()) {
                option.value = JSON.parse(option.valueString);
            } else {
                option.value = '';
            }
        } catch (e) {
            option.value = option.valueString;
        }
    };

    $scope.setResultCustomOptionPreset = function(index, presetName) {
        var option = $scope.formData.customOptions[index];
        var PRESETS = {
            'resultIcon': { name: 'resultIcon', text: '', value: '' },
            'resultText': { name: 'resultText', text: '', value: '' }
        };
        var preset = PRESETS[presetName];
        if (preset) {
            option.name = preset.name;
            option.text = preset.text;
            option.value = preset.value;
            option.valueString = typeof preset.value === 'object' ? JSON.stringify(preset.value) : String(preset.value);
        }
    };

    $scope.cancel = function() {
        $uibModalInstance.dismiss('cancel');
    };

    $scope.addNbMembers = function() {
        $scope.nbOfMembers = $scope.formData.members.length + 1;
        $scope.updateNbMembers();
    };

    $scope.updateNbMembers = function() {
        var num = $scope.nbOfMembers;
        var size = $scope.formData.members.length;
        if (num > size) {
            for (i = 0; i < num - size; i++) {
                $scope.formData.members.push({});
            }
        } else {
            $scope.formData.members.splice($scope.nbOfMembers, size - $scope.nbOfMembers);
        }
    };

    $scope.checkMembers = function() {
        var res = true;
        $scope.formData.members.forEach(function(m) {
            if (m._id === undefined) {
                res = false;
            }
        });
        return res;
    };

    $scope.getRaceTypeClass = function(s) {
        if (s !== undefined) {
            return s.replace(/ /g, '') + '-col';
        }
    };
    $scope.getSurfaceClass = function(surfaceName) {
        if (!surfaceName) return '';
        // Convert to lowercase and replace spaces with hyphens
        return 'surface-' + surfaceName.toLowerCase().replace(/\s+/g, '-');
    };

    $scope.onMetersChange = function() {
        if ($scope.autoconvert) {
            $scope.formData.race.racetype.miles = parseFloat($scope.formData.race.racetype.meters) * 0.000621371;
        }
    };

    $scope.onMilesChange = function() {
        if ($scope.autoconvert) {
            $scope.formData.race.racetype.meters = parseFloat($scope.formData.race.racetype.miles) * 1609.3440;
        }
    };

    $scope.updateMeters = function(leg){
        leg.meters = leg.miles * 1609.3440;
    };

    $scope.updateMiles = function(leg){
        leg.miles = leg.meters * 0.000621371;
    };

    $scope.toggleIsMultisport = function() {
        if ($scope.formData.race.isMultisport) {
            $scope.formData.legs = [];
            $scope.formData.legs[0] = {};
            $scope.formData.race.racetype = $scope.multisportRacetype;
        }else{
            $scope.formData.legs = null;
        }
    };

    $scope.createTriTemplate = function() {
        if ($scope.formData.race.isMultisport) {
            $scope.formData.race.racetype = $scope.multisportRacetype;
            $scope.formData.legs = [];
            $scope.formData.legs[0] = {};
            $scope.formData.legs[0].order=0;
            $scope.formData.legs[0].legName="Swim";
            $scope.formData.legs[0].legType="swim";
            $scope.formData.legs[1] = {};
            $scope.formData.legs[1].order=1;
            $scope.formData.legs[1].legName="Transition 1";
            $scope.formData.legs[1].isTransition=true;
            $scope.formData.legs[2] = {};
            $scope.formData.legs[2].order=2;
            $scope.formData.legs[2].legName="Bike";
            $scope.formData.legs[2].legType="bike";
            $scope.formData.legs[3] = {};
            $scope.formData.legs[3].order=3;
            $scope.formData.legs[3].legName="Transition 2";
            $scope.formData.legs[3].isTransition=true;
            $scope.formData.legs[4] = {};
            $scope.formData.legs[4].order=4;
            $scope.formData.legs[4].legName="Run";
            $scope.formData.legs[4].legType="run";            
        }
    };

    // =====================================
    // DATE PICKER CONFIG ==================
    // =====================================

    $scope.dateOptions = {
        formatDay: 'dd',
        formatMonth: 'MM',
        formatYear: 'yy',

        startingDay: 1
    };

    $scope.open = function($event) {
        $event.preventDefault();
        $event.stopPropagation();

        $scope.formData.opened = true;
    };

    //focus on racer if racename is already populated.
    $timeout(function() {       
        if ($scope.formData.race.racename !== undefined && $scope.formData.race.racename !== "") {
            $scope.$broadcast('memberFocus');
        }
    }, 400); //
    

}]);


angular.module('mcrrcApp.results').controller('ResultDetailslInstanceController', ['$scope', '$uibModalInstance', '$filter', 'result','race', 'MembersService', 'ResultsService', 'localStorageService', function($scope, $uibModalInstance, $filter, result, race, MembersService, ResultsService, localStorageService) {

    $scope.result = result;
    $scope.race = race;
    // if (race !== null && race !== undefined){
    //     $scope.result.race = race;
    // }else{
    //     $scope.race = race;
    // }

    $scope.cancel = function() {
        $uibModalInstance.dismiss('cancel');
    };

    $scope.getRaceTypeClass = function(s) {
        if (s !== undefined) {
            return s.replace(/ /g, '') + '-col';
        }
    };
}]);

// Race Edit Modal Controller
angular.module('mcrrcApp.results').controller('RaceEditModalInstanceController', ['$scope', '$uibModalInstance', '$q', 'race', 'ResultsService', 'UtilsService', 'MembersService', 'ResultExtractionService', 'NotificationService', 'correctionRequest', function($scope, $uibModalInstance, $q, race, ResultsService, UtilsService, MembersService, ResultExtractionService, NotificationService, correctionRequest) {
    // A member's correction request this edit was opened from, shown above
    // the form for reference (views/templates/correctionReference.html)
    $scope.correctionRequest = correctionRequest;
    

    
    // Create a deep copy of the race to avoid modifying the original
    $scope.race = JSON.parse(JSON.stringify(race));
    
    // Ensure achievements array exists and convert values to JSON strings for display
    if (!$scope.race.achievements) {
        $scope.race.achievements = [];
    } else {
        // Convert existing achievement values to JSON strings for display
        $scope.race.achievements.forEach(function(achievement) {
            if (achievement.value !== undefined && achievement.value !== null) {
                if (typeof achievement.value === 'object') {
                    achievement.valueString = JSON.stringify(achievement.value, null, 2);
                } else {
                    achievement.valueString = String(achievement.value);
                }
            } else {
                achievement.valueString = '';
            }
        });
    }
    
    // Ensure customOptions array exists and convert values to JSON strings for display
    if (!$scope.race.customOptions) {
        $scope.race.customOptions = [];
    } else {
        // Convert existing customOption values to JSON strings for display
        $scope.race.customOptions.forEach(function(option) {
            if (option.value !== undefined && option.value !== null) {
                if (typeof option.value === 'object') {
                    option.valueString = JSON.stringify(option.value, null, 2);
                } else {
                    option.valueString = String(option.value);
                }
            } else {
                option.valueString = '';
            }
        });
    }
    
    // Ensure photoLinks array exists
    if (!$scope.race.photoLinks) {
        $scope.race.photoLinks = [];
    }

    // Ensure location object exists
    if (!$scope.race.location) {
        $scope.race.location = { country: '', state: '' };
    }
    
    // Ensure racetype object exists
    if (!$scope.race.racetype) {
        $scope.race.racetype = {
            name: '',
            surface: 'road',
            miles: 0,
            isVariable: false
        };
    }
    
    // Convert date to Date object for the date picker
    if ($scope.race.racedate) {
        $scope.race.racedate = new Date($scope.race.racedate);
    }
    
    if($scope.race.isMultisport === undefined){
        $scope.race.isMultisport = false;
    }

    // Initialize data
    $scope.racetypesList = [];
    $scope.countries = [];
    $scope.states = [];
    $scope.autoconvert = true;
    $scope.opened = false;
    $scope.achievementsCollapsed = true;
    $scope.customOptionsCollapsed = !($scope.race.customOptions && $scope.race.customOptions.length > 0);
    $scope.photoLinksCollapsed = !($scope.race.photoLinks && $scope.race.photoLinks.length > 0);
    $scope.resultsCollapsed = true;
    
    // Load racetypes
    ResultsService.getRaceTypes({ sort: 'meters' }).then(function(racetypes) {
        $scope.racetypesList = racetypes;
    });
    
    // Load countries and states
    UtilsService.getCountries().then(function(countries) {
        $scope.countries = countries;
    });
    
    UtilsService.getStates().then(function(states) {
        $scope.states = states;
    });

    // Initialize results-related variables
    $scope.raceResults = [];
    $scope.loadingResults = false;
    $scope.resultsModified = false;
    
    // Load results when modal opens
    $scope.loadRaceResults = function() {
        if (!$scope.race._id) {
            console.log('No race ID available');
            return;
        }
        
        $scope.loadingResults = true;
        var filters = {
            raceid: $scope.race._id        
        };
        // Use getResults to fetch results for this race
        ResultsService.getResults({filters:filters}).then(function(results) {
            $scope.raceResults = results;
            
            // Initialize timeExp for each result
            $scope.raceResults.forEach(function(result) {
                if (result.time) {
                    result.timeExp = {
                        hours: Math.floor(result.time / 360000),
                        minutes: Math.floor(((result.time % 8640000) % 360000) / 6000),
                        seconds: Math.floor((((result.time % 8640000) % 360000) % 6000) / 100),
                        centiseconds: Math.floor((((result.time % 8640000) % 360000) % 6000) % 100)
                    };
                }
            });

            // Sort results by time (fastest first)
            $scope.raceResults.sort(function(result1, result2) {
                if (result1.time < result2.time) {
                    return -1;
                } else if (result1.time > result2.time) {
                    return 1;
                }
                return 0;
            });

            $scope.loadingResults = false;
        }).catch(function(error) {
            console.error('Error loading race results:', error);
            $scope.loadingResults = false;
        });
    };
    
    // Auto-load results when modal opens
    $scope.loadRaceResults();

    // Function to mark results as modified
    $scope.markResultsModified = function() {
        $scope.resultsModified = true;
    };

    // --- Retrieving ranking data from a results link -----------------------
    //
    // Same scrape the result extractor page does, but instead of creating
    // results it lines the scraped rows up against the results already stored
    // for this race and offers the differences as edits to confirm.

    $scope.extraction = {
        url: '',
        htmlSource: '',
        showPasteBox: false,
        loading: false,
        // Team members in the scraped results who have no result stored on this
        // race at all — offered as results to create.
        additions: [],
        // One entry per existing result with at least one differing field.
        proposals: null,
        // Every results table found on the page, so a wrong guess can be swapped
        tables: [],
        tableIndex: null,
        // The scraped table is kept so the column mapping can be corrected and
        // the proposals rebuilt without fetching the page again.
        tableHeaders: [],
        tableData: [],
        columnMapping: {},
        rowOptions: {},
        showMapping: false,
        error: null
    };

    $scope.mappableFields = ResultExtractionService.mappableFields;

    $scope.availableFieldsFor = function(header) {
        return ResultExtractionService.availableFieldsFor($scope.extraction.columnMapping, header);
    };

    // First non-empty value under a column, shown beside the dropdown so the
    // admin can tell what they are mapping without opening the source page.
    $scope.columnSample = function(header) {
        var row = ($scope.extraction.tableData || []).find(function(candidate) {
            return candidate[header];
        });
        return row ? row[header] : '';
    };

    // A field can only describe one column, so claiming it releases the other.
    $scope.onColumnMappingChange = function(header) {
        var field = $scope.extraction.columnMapping[header];
        if (field) {
            Object.keys($scope.extraction.columnMapping).forEach(function(other) {
                if (other !== header && $scope.extraction.columnMapping[other] === field) {
                    $scope.extraction.columnMapping[other] = null; // (null: "— ignore —")
                }
            });
        }
        rebuildProposals();
    };

    // The fields offered as edits, in the order they appear in the table.
    var EXTRACTABLE_FIELDS = [
        { key: 'time', label: 'Time', isTime: true },
        { key: 'agerank', label: 'Age rank' },
        { key: 'agetotal', label: 'Age total' },
        { key: 'genderrank', label: 'Gender rank' },
        { key: 'gendertotal', label: 'Gender total' },
        { key: 'overallrank', label: 'Overall rank' },
        { key: 'overalltotal', label: 'Overall total' }
    ];

    // Members who were on the team on race day, used for name matching. A race
    // from 2014 should match the 2014 roster, not today's.
    $scope.raceDayMembers = [];
    MembersService.getMembers({
        'filters[memberStatus]': 'all',
        'sort': 'firstname lastname'
    }).then(function(members) {
        $scope.allMembersForExtraction = members;
        $scope.raceDayMembers = ResultExtractionService.membersActiveOn(members, $scope.race.racedate);
    });

    function currentValue(result, field) {
        return field === 'time' ? result.time : (result.ranking ? result.ranking[field] : undefined);
    }

    // Centiseconds split into the h/m/s/cs inputs the results table binds to
    function timeExpFor(centiseconds) {
        return {
            hours: Math.floor(centiseconds / 360000),
            minutes: Math.floor(((centiseconds % 8640000) % 360000) / 6000),
            seconds: Math.floor((((centiseconds % 8640000) % 360000) % 6000) / 100),
            centiseconds: Math.floor((((centiseconds % 8640000) % 360000) % 6000) % 100)
        };
    }

    function isEmptyValue(value) {
        return value === undefined || value === null || value === '' || value <= 0;
    }

    // Keep a freshly scraped table, guess its columns, and build the first set
    // of proposals. Shared by the two ways of getting one: fetching a URL, and
    // pasting page source.
    function receiveTable(data, sourceUrl) {
        if (!data || !data.success) {
            $scope.extraction.error = (data && data.error) || 'Failed to load the results table';
            $scope.extraction.loading = false;
            return;
        }

        var url = sourceUrl || '';
        var isParkrun = url.includes('parkrun.') || data.source === 'parkrun';

        $scope.extraction.tables = data.tables || [];
        $scope.extraction.tableHeaders = data.headers || [];
        $scope.extraction.tableData = data.data || [];
        $scope.extraction.columnMapping = ResultExtractionService.guessColumnMapping(
            isParkrun ? 'parkrun.' : url, data.headers, { fallbackToGenericHeaders: true });
        $scope.extraction.rowOptions = {
            stripPersonalBest: isParkrun,
            stripDigitsFromGender: isParkrun
        };

        rebuildProposals(true);
    }

    // Re-derive the proposals from the stored table and the current mapping.
    // Called again whenever the admin corrects a column.
    function rebuildProposals(isFirstRun) {
            var columnMapping = $scope.extraction.columnMapping;
            var options = $scope.extraction.rowOptions;
            var tableData = $scope.extraction.tableData || [];

            // Race-day roster, falling back to whatever is loaded if the member
            // list has not come back yet.
            var members = $scope.raceDayMembers && $scope.raceDayMembers.length
                ? $scope.raceDayMembers
                : ($scope.allMembersForExtraction || []);

            var proposals = [];
            var additions = [];

            tableData.forEach(function(row) {
                var parsed = ResultExtractionService.parseRow(row, columnMapping, tableData, options);
                if (!parsed) return;

                var member = ResultExtractionService.matchMember(parsed.firstname, parsed.lastname, members);
                if (!member) return; // not one of ours, ignore silently

                // Find the stored result for that member on this race
                var existing = $scope.raceResults.find(function(result) {
                    return (result.members || []).some(function(resultMember) {
                        return resultMember._id === member._id;
                    });
                });

                // On the team on race day and in the results, but with nothing
                // stored — offer to create the result rather than just noting it.
                if (!existing) {
                    additions.push({
                        name: member.firstname + ' ' + member.lastname,
                        member: member,
                        parsed: parsed,
                        values: EXTRACTABLE_FIELDS.map(function(field) {
                            var scraped = field.key === 'time' ? parsed.time : parsed.ranking[field.key];
                            if (isEmptyValue(scraped)) return null;
                            return { label: field.label, value: scraped, isTime: field.isTime };
                        }).filter(function(value) { return value !== null; }),
                        add: true
                    });
                    return;
                }

                var changes = EXTRACTABLE_FIELDS.map(function(field) {
                    var scraped = field.key === 'time' ? parsed.time : parsed.ranking[field.key];
                    if (isEmptyValue(scraped)) return null;

                    var current = currentValue(existing, field.key);
                    if (!isEmptyValue(current) && Number(current) === Number(scraped)) return null;

                    return {
                        key: field.key,
                        label: field.label,
                        isTime: field.isTime,
                        current: current,
                        scraped: scraped,
                        // Filling a blank is nearly always right, so it starts
                        // ticked; overwriting a value an admin may have entered
                        // by hand does not.
                        wasEmpty: isEmptyValue(current),
                        apply: isEmptyValue(current)
                    };
                }).filter(function(change) { return change !== null; });

                if (changes.length > 0) {
                    proposals.push({
                        result: existing,
                        name: member.firstname + ' ' + member.lastname,
                        changes: changes
                    });
                }
            });

            $scope.extraction.proposals = proposals;
            $scope.extraction.additions = additions;
            $scope.extraction.loading = false;

            if (isFirstRun && proposals.length === 0 && additions.length === 0) {
                // Most often a column was read wrongly, so point at the fix
                $scope.extraction.showMapping = true;
                NotificationService.showNotifiction(true,
                    'Nothing matched — check the column mapping below');
            }
    }

    function extractionFailed(response) {
        $scope.extraction.error = (response && response.data && response.data.error) ||
            'Failed to load the results table';
        $scope.extraction.loading = false;
    }

    function startExtraction() {
        $scope.extraction.loading = true;
        $scope.extraction.error = null;
        $scope.extraction.proposals = null;
        $scope.extraction.additions = [];
    }

    // Re-read the page, taking a different one of the tables found on it
    $scope.useTable = function(tableIndex) {
        $scope.extraction.tableIndex = tableIndex;
        if (($scope.extraction.htmlSource || '').trim()) {
            $scope.parsePastedResults(tableIndex);
        } else {
            $scope.fetchResultsFromLink(tableIndex);
        }
    };

    $scope.fetchResultsFromLink = function(tableIndex) {
        var url = ($scope.extraction.url || '').trim();
        if (!url) return;

        startExtraction();
        ResultExtractionService.fetchTable(url, tableIndex).then(function(data) {
            receiveTable(data, url);
        }).catch(extractionFailed);
    };

    // For sites that block server-side requests: the admin opens the page in
    // their browser, copies the source, and pastes it here.
    $scope.parsePastedResults = function(tableIndex) {
        var html = ($scope.extraction.htmlSource || '').trim();
        if (!html) return;

        startExtraction();
        ResultExtractionService.parseHtmlSource(html, tableIndex).then(function(data) {
            // The URL box may still hold the page the source came from; it is
            // used for the per-site column guesses and stored on edited results.
            receiveTable(data, ($scope.extraction.url || '').trim());
        }).catch(extractionFailed);
    };

    $scope.proposedChangeCount = function() {
        if (!$scope.extraction.proposals) return 0;
        return $scope.extraction.proposals.reduce(function(count, proposal) {
            return count + proposal.changes.filter(function(change) { return change.apply; }).length;
        }, 0);
    };

    $scope.proposedAdditionCount = function() {
        return ($scope.extraction.additions || []).filter(function(addition) {
            return addition.add;
        }).length;
    };

    $scope.setAllProposedChanges = function(apply) {
        ($scope.extraction.proposals || []).forEach(function(proposal) {
            proposal.changes.forEach(function(change) { change.apply = apply; });
        });
        ($scope.extraction.additions || []).forEach(function(addition) {
            addition.add = apply;
        });
    };

    // Write the confirmed changes onto the loaded results, and add the confirmed
    // new ones to the table. Nothing is persisted until the admin saves the
    // race, same as every other edit in this modal.
    $scope.applyProposedChanges = function() {
        var resultLink = ($scope.extraction.url || '').trim();
        var applied = 0;

        ($scope.extraction.proposals || []).forEach(function(proposal) {
            proposal.changes.forEach(function(change) {
                if (!change.apply) return;
                if (change.key === 'time') {
                    proposal.result.time = change.scraped;
                    proposal.result.timeExp = timeExpFor(change.scraped);
                } else {
                    if (!proposal.result.ranking) proposal.result.ranking = {};
                    proposal.result.ranking[change.key] = change.scraped;
                }
                applied++;
            });

            // The link the data came from, so the next admin can check the
            // source. Empty when the HTML was pasted without a URL.
            if (!proposal.result.resultlink && resultLink) {
                proposal.result.resultlink = resultLink;
            }
        });

        var added = 0;
        ($scope.extraction.additions || []).forEach(function(addition) {
            if (!addition.add) return;
            // Goes into the same table as the stored results so it can be
            // checked and edited before saving; created on save, not now.
            $scope.raceResults.push({
                isNew: true,
                members: [addition.member],
                time: addition.parsed.time,
                timeExp: timeExpFor(addition.parsed.time),
                ranking: angular.copy(addition.parsed.ranking),
                resultlink: resultLink,
                isRecordEligible: true,
                comments: '',
                legs: []
            });
            added++;
        });

        if (added > 0) {
            $scope.raceResults.sort(function(result1, result2) {
                return (result1.time || 0) - (result2.time || 0);
            });
        }

        if (applied > 0 || added > 0) {
            $scope.markResultsModified();
        }
        $scope.extraction.proposals = null;
        $scope.extraction.additions = [];

        var parts = [];
        if (applied > 0) parts.push(applied + (applied === 1 ? ' change' : ' changes'));
        if (added > 0) parts.push(added + (added === 1 ? ' new result' : ' new results'));
        NotificationService.showNotifiction(true,
            (parts.length ? parts.join(' and ') : 'Nothing') + ' applied — save the race to keep them');
    };

    $scope.discardProposedChanges = function() {
        $scope.extraction.proposals = null;
        $scope.extraction.additions = [];
        // Drop the scraped table too, so the panel goes back to a clean start
        // rather than leaving a mapping UI with nothing behind it.
        $scope.extraction.tableHeaders = [];
        $scope.extraction.tableData = [];
        $scope.extraction.tables = [];
        $scope.extraction.showMapping = false;
    };

    // Drop a result that was added from an extraction but not saved yet
    $scope.removeNewResult = function(index) {
        $scope.raceResults.splice(index, 1);
    };


    // Helper functions
    $scope.getRaceTypeClass = function(surface) {
        if (surface !== undefined) {
            return surface.replace(/ /g, '') + 'surface';
        }
    };
    
    $scope.open = function($event) {
        $event.preventDefault();
        $event.stopPropagation();
        $scope.opened = true;
    };
    
    $scope.onMetersChange = function() {
        if ($scope.autoconvert && $scope.race.racetype.meters) {
            $scope.race.racetype.miles = ($scope.race.racetype.meters * 0.000621371).toFixed(2);
        }
    };
    
    $scope.onMilesChange = function() {
        if ($scope.autoconvert && $scope.race.racetype.miles) {
            $scope.race.racetype.meters = Math.round($scope.race.racetype.miles * 1609.34);
        }
    };
    
    // Watch for country changes and nullify state if not USA
    $scope.$watch('race.location.country', function(newCountry, oldCountry) {
        if (newCountry !== oldCountry && newCountry !== 'USA') {
            $scope.race.location.state = null;
        }
    });
    

    
    $scope.addAchievement = function() {
        $scope.race.achievements.push({
            name: '',
            text: '',
            value: '',
            valueString: ''
        });
    };
    
    $scope.removeAchievement = function(index) {
        $scope.race.achievements.splice(index, 1);
    };
    
    $scope.updateAchievementValue = function(index) {
        var achievement = $scope.race.achievements[index];
        try {
            if (achievement.valueString && achievement.valueString.trim()) {
                achievement.value = JSON.parse(achievement.valueString);
            } else {
                achievement.value = '';
            }
        } catch (e) {
            // Keep the string value if JSON parsing fails
            achievement.value = achievement.valueString;
        }
    };
    
    $scope.addCustomOption = function() {
        $scope.race.customOptions.push({
            name: '',
            text: '',
            value: '',
            valueString: ''
        });
    };
    
    $scope.removeCustomOption = function(index) {
        $scope.race.customOptions.splice(index, 1);
    };
    
    $scope.updateCustomOptionValue = function(index) {
        var option = $scope.race.customOptions[index];
        try {
            if (option.valueString && option.valueString.trim()) {
                option.value = JSON.parse(option.valueString);
            } else {
                option.value = '';
            }
        } catch (e) {
            // Keep the string value if JSON parsing fails
            option.value = option.valueString;
        }
    };

    $scope.setRaceCustomOptionPreset = function(index, presetName) {
        var option = $scope.race.customOptions[index];
        var PRESETS = {
            'raceIcon': { name: 'raceIcon', text: '', value: '' },
            'raceText': { name: 'raceText', text: '', value: '' }
        };
        var preset = PRESETS[presetName];
        if (preset) {
            option.name = preset.name;
            option.text = preset.text;
            option.value = preset.value;
            option.valueString = typeof preset.value === 'object' ? JSON.stringify(preset.value) : String(preset.value);
        }
    };
    
    $scope.isAchievementDisabled = function(achievement) {
        return achievement.name === 'newLocation';
    };
    
    $scope.toggleAchievements = function() {
        $scope.achievementsCollapsed = !$scope.achievementsCollapsed;
    };
    
    $scope.toggleCustomOptions = function() {
        $scope.customOptionsCollapsed = !$scope.customOptionsCollapsed;
    };

    $scope.togglePhotoLinks = function() {
        $scope.photoLinksCollapsed = !$scope.photoLinksCollapsed;
    };

    $scope.addPhotoLink = function() {
        $scope.race.photoLinks.push({ url: '', label: '' });
        $scope.photoLinksCollapsed = false;
    };

    $scope.removePhotoLink = function(index) {
        $scope.race.photoLinks.splice(index, 1);
    };

    $scope.toggleResults = function() {
        $scope.resultsCollapsed = !$scope.resultsCollapsed;
    };
    
    
    
    // Delete a single result
    $scope.deleteResult = function(result, index) {
        if (confirm('Are you sure you want to delete this result?')) {
            ResultsService.deleteResult(result._id).then(function() {
                $scope.raceResults.splice(index, 1);
            }).catch(function(error) {
                console.error('Error deleting result:', error);
            });
        }
    };

    $scope.updateTime = function(result) {
        // Ensure all time components are numbers
        result.timeExp.hours = parseInt(result.timeExp.hours) || 0;
        result.timeExp.minutes = parseInt(result.timeExp.minutes) || 0;
        result.timeExp.seconds = parseInt(result.timeExp.seconds) || 0;
        result.timeExp.centiseconds = parseInt(result.timeExp.centiseconds) || 0;

        // Calculate total time in centiseconds
        result.time = (result.timeExp.hours * 3600 + 
                      result.timeExp.minutes * 60 + 
                      result.timeExp.seconds) * 100 + 
                      result.timeExp.centiseconds;
        $scope.markResultsModified();
    };
    
    $scope.save = function() {
        
        // Process all achievement values before saving
        if ($scope.race.achievements) {
            $scope.race.achievements.forEach(function(achievement, index) {
                $scope.updateAchievementValue(index);
            });
        }
        
        // Process all custom option values before saving
        if ($scope.race.customOptions) {
            $scope.race.customOptions.forEach(function(option, index) {
                $scope.updateCustomOptionValue(index);
            });
        }
       
        // One save at a time: the button is disabled until this one is done
        if ($scope.isSaving) return;
        $scope.isSaving = true;

        // Save the race first
        ResultsService.updateRace($scope.race).then(function(updatedRace) {
            // A failed save has already said so (ResultsService); the form
            // stays open with what was typed, to try again
            if (!updatedRace) {
                $scope.isSaving = false;
                return;
            }

            // Results added from an extraction have no _id yet: they are created
            // against this race, while the rest are updated in place.
            var newResults = ($scope.raceResults || []).filter(function(result) {
                return result.isNew;
            });
            var storedResults = ($scope.raceResults || []).filter(function(result) {
                return !result.isNew;
            });

            var work = [];

            if ($scope.resultsModified && storedResults.length > 0) {
                var resultsToUpdate = storedResults.map(function(result) {
                    return {
                        _id: result._id,
                        time: result.time,
                        ranking: result.ranking,
                        members: result.members,
                        legs: result.legs,
                        comments: result.comments,
                        resultlink: result.resultlink,
                        isRecordEligible: result.isRecordEligible,
                        customOptions: result.customOptions,
                        achievements: result.achievements
                    };
                });
                work.push(ResultsService.updateResultsBulk(resultsToUpdate).then(function(response) {
                    updatedRace.results = response.results;
                }));
            }

            if (newResults.length > 0) {
                var resultsToCreate = newResults.map(function(result) {
                    return {
                        time: result.time,
                        ranking: result.ranking,
                        members: result.members,
                        legs: result.legs || [],
                        comments: result.comments || '',
                        resultlink: result.resultlink || '',
                        isRecordEligible: result.isRecordEligible !== false
                    };
                });
                // The bulk endpoint attaches these to the existing race by _id,
                // and works out age grades and personal bests as it goes.
                work.push(ResultsService.saveResultsBulk(resultsToCreate, $scope.race));
            }

            if (work.length === 0) {
                $uibModalInstance.close(updatedRace);
                return;
            }

            $q.all(work).then(function() {
                $uibModalInstance.close(updatedRace);
            }).catch(function(error) {
                // The race itself is saved, but not its results: say so and
                // stay open, so the admin can try again (and a correction
                // request this was opened from is not marked handled)
                console.error('Error saving results:', error);
                NotificationService.showNotifiction(false, 'The race was saved, but its results could not be. Please try again.');
                $scope.isSaving = false;
            });
        }).catch(function(error) {
            console.error('Error saving race:', error);
            NotificationService.showNotifiction(false, 'Error while saving the race. Please try again.');
            $scope.isSaving = false;
        });
    };
    
    $scope.cancel = function() {
        $uibModalInstance.dismiss('cancel');
    };
}]);


