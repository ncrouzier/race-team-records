// Correction requests (app/correctionRoutes.js): members suggest fixes to
// their own results. (Admins review them on /corrections: ng/pages/corrections.)
angular.module('mcrrcApp').factory('CorrectionService', ['$http', '$uibModal', function ($http, $uibModal) {

    var factory = {};

    function data(res) {
        return res.data;
    }

    // { role, request, values, runners, isMultisport } for the logged-in user
    factory.forResult = function (resultId) {
        return $http.get('/api/results/' + resultId + '/correction').then(data);
    };

    factory.send = function (resultId, values, note) {
        return $http.post('/api/results/' + resultId + '/correction', { values: values, note: note }).then(data);
    };

    factory.withdraw = function (id) {
        return $http.delete('/api/corrections/' + id).then(data);
    };

    // The member's form. status: what forResult answered. Resolves 'sent' or
    // 'withdrawn'; rejects when closed without either.
    factory.openRequestModal = function (status) {
        return $uibModal.open({
            templateUrl: 'views/modals/correctionRequestModal.html',
            controller: 'CorrectionRequestModalController',
            size: 'lg',
            backdrop: 'static',
            resolve: {
                status: function () { return status; }
            }
        }).result;
    };

    return factory;
}]);
