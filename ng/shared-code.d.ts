// Rules the server and the pages share: plain JavaScript, tested on its own.
// Whoever imports one says what it uses of it:
//   import requirements from '../../../config/teamRequirements.js';
//   const rules: Rules = requirements;
declare module '*/config/locations.js' { const shared: any; export default shared; }
declare module '*/config/returnPath.js' { const shared: any; export default shared; }
declare module '*/config/teamRequirements.js' { const shared: any; export default shared; }
declare module '*/app/correctionRequests.js' { const shared: any; export default shared; }
declare module '*/app/memberRaceCounts.js' { const shared: any; export default shared; }
declare module '*/app/raceSeriesStats.js' { const shared: any; export default shared; }
declare module '*/app/resultStanding.js' { const shared: any; export default shared; }
declare module '*/app/timedRaces.js' { const shared: any; export default shared; }
declare module '*/app/resultSubmissions.js' { const shared: any; export default shared; }
