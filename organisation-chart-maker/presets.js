/* Organisation Chart Maker: the Quick Start organisations.

   Each is written as three short tables, the same as the workbook's sheets:
     roles   'Role name|Role group'
     teams   'Team name'
     people  'Name|Title|Role|Team|lead|Line manager|Coordinates with|Location'
             (lead: 1 for a team leader)
   Every one shows something the tool does: a person in two teams or holding two roles
   (two rows), a team with no leader, a second top, coordination between people.     */
(function (global) {
  'use strict';
  var OC = global.OC || (typeof require === 'function' ? require('./oc-core.js') : null);
  var Q = {
    software: {
      label: 'Software company', name: 'Software company',
      roles: ['Executive|Leadership', 'Engineering manager|Engineering', 'Software engineer|Engineering', 'Site reliability engineer|Engineering',
        'QA engineer|Engineering', 'Product manager|Product', 'Designer|Product', 'Accountant|Finance'],
      teams: ['Leadership', 'Platform', 'Mobile', 'Design', 'Finance'],
      people: [
        'Maya Thompson|Chief Executive Officer|Executive|Leadership||||Sydney',
        'Daniel Okafor|Chief Technology Officer|Executive|Leadership||Maya Thompson|Lucas Moreau|Sydney',
        'Priya Raman|Chief Financial Officer|Executive|Leadership||Maya Thompson||Sydney',
        'Lucas Moreau|Head of Product|Executive|Leadership||Maya Thompson||London',
        'Ken Watanabe|Engineering Manager|Engineering manager|Platform|1|Daniel Okafor||Sydney',
        'Ken Watanabe|Engineering Manager|Engineering manager|Mobile|1|Daniel Okafor||Sydney',
        'Aisha Rahman|Senior Software Engineer|Software engineer|Platform||Ken Watanabe||Sydney',
        'Tom Fischer|Software Engineer|Software engineer|Platform||Ken Watanabe||Remote',
        'Grace Kim|Site Reliability Engineer|Site reliability engineer|Platform||Ken Watanabe||Singapore',
        'Mateo Silva|Mobile Engineer|Software engineer|Mobile||Ken Watanabe||London',
        'Hannah Becker|Mobile Engineer|Software engineer|Mobile||Ken Watanabe||Remote',
        'Yusuf Demir|QA Engineer|QA engineer|Mobile||Ken Watanabe||Singapore',
        'Sofia Rossi|Product Manager|Product manager|Platform||Lucas Moreau|Ken Watanabe; Aisha Rahman|London',
        'Liam Walsh|Product Manager|Product manager|Mobile||Lucas Moreau|Ken Watanabe|London',
        'Chloe Martin|Lead Designer|Designer|Design|1|Lucas Moreau|Sofia Rossi; Liam Walsh|London',
        'Noah Williams|Product Designer|Designer|Design||Chloe Martin||Remote',
        'Elena Petrova|Finance Manager|Accountant|Finance|1|Priya Raman||Sydney',
        'Arjun Mehta|Accountant|Accountant|Finance||Elena Petrova||Sydney'
      ]
    },
    hospital: {
      label: 'Hospital ward', name: 'Ward 4B',
      roles: ['Nurse unit manager|Nursing', 'Clinical nurse specialist|Nursing', 'Registered nurse|Nursing', 'Enrolled nurse|Nursing',
        'Consultant|Medical', 'Registrar|Medical', 'Resident medical officer|Medical', 'Physiotherapist|Allied health', 'Pharmacist|Allied health', 'Ward clerk|Administration'],
      teams: ['Ward leadership', 'Day shift', 'Night shift', 'Medical', 'Allied health'],
      people: [
        'Rachel Adams|Nurse Unit Manager|Nurse unit manager|Ward leadership|1|||',
        'Helen Carter|Head of General Medicine|Consultant|Medical|1||Rachel Adams|',
        'Omar Haddad|Medical Registrar|Registrar|Medical||Helen Carter||',
        'Lily Nguyen|Resident|Resident medical officer|Medical||Helen Carter||',
        'James Wilson|Clinical Nurse Specialist|Clinical nurse specialist|Day shift|1|Rachel Adams||',
        'Fatima Ali|Registered Nurse|Registered nurse|Day shift||James Wilson||',
        'Ben Taylor|Registered Nurse|Registered nurse|Day shift||James Wilson||',
        'Mia Robinson|Enrolled Nurse|Enrolled nurse|Day shift||James Wilson||',
        'Grace Byrne|Clinical Nurse Specialist|Clinical nurse specialist|Night shift|1|Rachel Adams||',
        'Samuel Brown|Registered Nurse|Registered nurse|Night shift||Grace Byrne||',
        'Ava Lewis|Registered Nurse|Registered nurse|Night shift||Grace Byrne||',
        'Ben Taylor|Registered Nurse|Registered nurse|Night shift||Grace Byrne||',
        'Ethan Clarke|Physiotherapist|Physiotherapist|Allied health||Rachel Adams|James Wilson|',
        'Zoe Martin|Clinical Pharmacist|Pharmacist|Allied health||Rachel Adams|Omar Haddad|',
        'Peter Hall|Ward Clerk|Ward clerk|Ward leadership||Rachel Adams||'
      ]
    },
    school: {
      label: 'School', name: 'Secondary school',
      roles: ['Principal|Leadership', 'Deputy principal|Leadership', 'Business manager|Leadership', 'Head of department|Teaching', 'Teacher|Teaching',
        'Lab technician|Support', 'Counsellor|Support'],
      teams: ['Leadership', 'Mathematics', 'Science', 'English', 'Student support'],
      people: [
        'Margaret Chen|Principal|Principal|Leadership||||North campus',
        'David Osei|Deputy Principal|Deputy principal|Leadership||Margaret Chen||North campus',
        'Sarah Johnson|Business Manager|Business manager|Leadership||Margaret Chen||North campus',
        'Robert Novak|Head of Mathematics|Head of department|Mathematics|1|David Osei||North campus',
        'Emily Davis|Mathematics Teacher|Teacher|Mathematics||Robert Novak||North campus',
        'Kwame Mensah|Mathematics and Physics Teacher|Teacher|Mathematics||Robert Novak||South campus',
        'Anna Kowalski|Head of Science|Head of department|Science|1|David Osei||South campus',
        'Kwame Mensah|Mathematics and Physics Teacher|Teacher|Science||Anna Kowalski||South campus',
        'Raj Patel|Chemistry Teacher|Teacher|Science||Anna Kowalski||South campus',
        'Laura Schmidt|Laboratory Technician|Lab technician|Science||Anna Kowalski||South campus',
        'Michael Brown|Head of English|Head of department|English|1|David Osei||North campus',
        'Olivia Wright|English Teacher|Teacher|English||Michael Brown||North campus',
        'Hiroshi Tanaka|English Teacher|Teacher|English||Michael Brown||South campus',
        'Nadia Haddad|School Counsellor|Counsellor|Student support|1|David Osei|Robert Novak; Anna Kowalski; Michael Brown|North campus'
      ]
    },
    projects: {
      label: 'Project matrix', name: 'Construction projects',
      roles: ['Director|Leadership', 'Project manager|Project management', 'Structural engineer|Engineering', 'Project engineer|Engineering',
        'Planner|Project controls', 'Cost controller|Project controls', 'Safety advisor|Health and safety'],
      teams: ['Executive', 'Harbour bridge upgrade', 'Riverside hospital'],
      people: [
        'Victoria Hughes|Operations Director|Director|Executive||||Perth',
        'Andrew Kim|Head of Engineering|Director|Executive||Victoria Hughes||Perth',
        'Ines Garcia|Head of Project Controls|Director|Executive||Victoria Hughes||Perth',
        'Paul Murphy|Project Manager|Project manager|Harbour bridge upgrade|1|Victoria Hughes||Sydney',
        'Chen Wei|Project Manager|Project manager|Riverside hospital|1|Victoria Hughes||Perth',
        'Sophie Turner|Senior Structural Engineer|Structural engineer|Harbour bridge upgrade||Andrew Kim|Paul Murphy|Sydney',
        'Marco Bianchi|Project Engineer|Project engineer|Riverside hospital||Andrew Kim|Chen Wei|Perth',
        'Marco Bianchi|Project Engineer|Project engineer|Harbour bridge upgrade||Andrew Kim|Paul Murphy|Perth',
        'Josh Reid|Graduate Engineer|Project engineer|Riverside hospital||Andrew Kim|Chen Wei; Marco Bianchi|Perth',
        'Leah Cohen|Senior Planner|Planner|Harbour bridge upgrade||Ines Garcia|Paul Murphy|Sydney',
        'Leah Cohen|Senior Planner|Planner|Riverside hospital||Ines Garcia|Chen Wei|Sydney',
        'Daniel Park|Cost Controller|Cost controller|Riverside hospital||Ines Garcia|Chen Wei|Perth',
        'Amira Hassan|Safety Advisor|Safety advisor|Harbour bridge upgrade||Victoria Hughes|Paul Murphy|Sydney'
      ]
    },
    design: {
      label: 'Design project', name: 'Design project',
      roles: ['Client Project Principal|Client', 'Project Manager|Project leadership', 'Design Manager|Project leadership',
        'Project Safety Advisor|Advisory', 'Technical Advisor|Advisory', 'Commercial Advisor|Advisory',
        'SME / Team Lead|Design', 'Engineer|Design', 'Drafter|Design'],
      teams: ['Client', 'Project management', 'Advisory', 'Civils', 'Mechanical', 'Structurals', 'Electricals - Primary', 'Electricals - Secondary', 'Telecommunications'],
      people: [
        'Catherine Doyle|Client Project Principal|Client Project Principal|Client||||Brisbane',
        'James Okoro|Project Manager|Project Manager|Project management|1|Catherine Doyle||Brisbane',
        'Sarah Lim|Design Manager|Design Manager|Project management||James Okoro||Brisbane',
        'Michael Grant|Project Safety Advisor|Project Safety Advisor|Advisory||James Okoro|Sarah Lim|Brisbane',
        'Anita Desai|Technical Advisor|Technical Advisor|Advisory||James Okoro|Sarah Lim|Brisbane',
        'Robert Hayes|Commercial Advisor|Commercial Advisor|Advisory|||James Okoro|Brisbane',
        'Grace Whitfield|Civil Lead|SME / Team Lead|Civils|1|Sarah Lim||Brisbane',
        'Liam Doherty|Senior Civil Engineer|Engineer|Civils||Grace Whitfield||Brisbane',
        'Priya Nair|Civil Engineer|Engineer|Civils||Grace Whitfield||Brisbane',
        'Tom Brennan|Civil Drafter|Drafter|Civils||Grace Whitfield||Brisbane',
        'Marcus Lindqvist|Mechanical Lead|SME / Team Lead|Mechanical|1|Sarah Lim|Grace Whitfield|Brisbane',
        'Aiko Sato|Senior Mechanical Engineer|Engineer|Mechanical||Marcus Lindqvist||Brisbane',
        'Ravi Shankar|Mechanical Engineer|Engineer|Mechanical||Marcus Lindqvist||Brisbane',
        'Ella Morgan|Mechanical Drafter|Drafter|Mechanical||Marcus Lindqvist||Brisbane',
        'Sanjay Patel|Structural Lead|SME / Team Lead|Structurals|1|Sarah Lim||Brisbane',
        'Charlotte Evans|Senior Structural Engineer|Engineer|Structurals||Sanjay Patel||Brisbane',
        'Diego Alvarez|Structural Engineer|Engineer|Structurals||Sanjay Patel||Brisbane',
        'Jack Thornton|Structural Drafter|Drafter|Structurals||Sanjay Patel||Brisbane',
        'Helen Zhou|Primary Electrical Lead|SME / Team Lead|Electricals - Primary|1|Sarah Lim||Melbourne',
        'Ahmed Karimi|Senior Primary Electrical Engineer|Engineer|Electricals - Primary||Helen Zhou||Melbourne',
        'Lucy Bennett|Primary Electrical Engineer|Engineer|Electricals - Primary||Helen Zhou||Melbourne',
        'Oscar Reyes|Primary Electrical Drafter|Drafter|Electricals - Primary||Helen Zhou||Melbourne',
        'Fiona McLeod|Secondary Electrical Lead|SME / Team Lead|Electricals - Secondary|1|Sarah Lim|Helen Zhou|Melbourne',
        'Kenji Nakamura|Senior Secondary Electrical Engineer|Engineer|Electricals - Secondary||Fiona McLeod||Melbourne',
        'Zara Ahmed|Secondary Electrical Engineer|Engineer|Electricals - Secondary||Fiona McLeod||Melbourne',
        'Ben Walsh|Secondary Electrical Drafter|Drafter|Electricals - Secondary||Fiona McLeod||Melbourne',
        'Rahul Verma|Telecommunications Lead|SME / Team Lead|Telecommunications|1|Sarah Lim|Fiona McLeod|Brisbane',
        'Isabella Costa|Senior Telecommunications Engineer|Engineer|Telecommunications||Rahul Verma||Brisbane',
        'Nathan Price|Telecommunications Engineer|Engineer|Telecommunications||Rahul Verma||Brisbane',
        'Mei Lin|Telecommunications Drafter|Drafter|Telecommunications||Rahul Verma||Brisbane'
      ]
    }
  };
  var KEYS = Object.keys(Q);
  function build(k) {
    var q = Q[k];
    if (!q) return null;
    return OC.clean({
      name: q.name,
      roles: q.roles.map(function (r) { var p = r.split('|'); return { name: p[0], group: p[1] || '' }; }),
      teams: q.teams.map(function (t) { return { name: t }; }),
      people: q.people.map(function (r) {
        var p = r.split('|');
        return { name: p[0], title: p[1], role: p[2], team: p[3], lead: p[4] === '1', mgr: p[5] || '', coord: p[6] || '', loc: p[7] || '' };
      })
    });
  }
  var API = { keys: KEYS, build: build, label: function (k) { return Q[k] ? Q[k].label : ''; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else global.OCPresets = API;
})(typeof window !== 'undefined' ? window : globalThis);
