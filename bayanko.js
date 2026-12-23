/*
 * Bayan Ko: An Alternate History - simulation helpers.
 *
 * The scene files (source/scenes/*.dry) call these functions from their
 * on-arrival blocks via window.BK. Q is the dendry qualities object.
 * This file is also loadable from node (module.exports) so the monthly
 * model can be tested and balanced outside the browser.
 */
(function (root) {
  var BK = {};

  BK.clamp = function (x, lo, hi) {
    if (typeof x !== 'number' || isNaN(x)) return lo;
    return Math.max(lo, Math.min(hi, x));
  };

  BK.CLAMPED = {
    pro_democracy: [0, 100], student_mobilization: [0, 100], student_radicalism: [0, 100],
    left_relation: [0, 100], church_relation: [0, 100], business_relation: [0, 100],
    lopez_relation: [0, 100], np_rebels: [0, 100], us_relation: [0, 100],
    press_strength: [0, 100], opposition_unity: [0, 100], military_constitutionalism: [0, 100],
    intel: [0, 100], marcos_approval: [0, 100], ml_plan: [0, 100], ml_pretext: [0, 100],
    ml_exposed: [0, 100], afp_loyalty: [0, 100], us_backing_marcos: [0, 100],
    imelda_influence: [0, 100], enrile_influence: [0, 100], ver_influence: [0, 100],
    cpp_militancy: [0, 100], mindanao_tension: [0, 100], concon_independent: [0, 100],
    concon_ban_marcos: [0, 100], concon_parliamentary: [0, 100], np_machine: [0, 20],
    poll_watchers: [0, 10], resources: [-5, 40]
  };

  BK.clampAll = function (Q) {
    for (var k in BK.CLAMPED) {
      if (Q[k] !== undefined) Q[k] = BK.clamp(Q[k], BK.CLAMPED[k][0], BK.CLAMPED[k][1]);
    }
    var f;
    for (var i = 0; i < Q.factions.length; i++) {
      f = Q.factions[i];
      Q[f + '_dissent'] = BK.clamp(Q[f + '_dissent'], 0, 100);
      Q[f + '_strength'] = BK.clamp(Q[f + '_strength'], 1, 100);
    }
    Q.npa_strength = Math.max(20, Math.round(Q.npa_strength));
  };

  BK.dissent = function (Q) {
    var tot = 0, w = 0;
    for (var i = 0; i < Q.factions.length; i++) {
      var f = Q.factions[i];
      tot += Q[f + '_strength'] * Q[f + '_dissent'];
      w += Q[f + '_strength'];
    }
    Q.dissent_percent = Math.round(tot / w);
    return Q.dissent_percent;
  };

  // normalise each region to 100 and compute national figures
  BK.normalize = function (Q) {
    var nat = {lp: 0, np: 0, other: 0}, popTot = 0;
    for (var i = 0; i < Q.regions.length; i++) {
      var r = Q.regions[i], s = 0, p;
      for (var j = 0; j < Q.parties.length; j++) {
        p = Q.parties[j];
        Q[r + '_' + p] = Math.max(1, Q[r + '_' + p]);
        s += Q[r + '_' + p];
      }
      for (j = 0; j < Q.parties.length; j++) {
        p = Q.parties[j];
        Q[r + '_' + p] = 100 * Q[r + '_' + p] / s;
        Q[r + '_' + p + '_disp'] = Math.round(Q[r + '_' + p]);
        nat[p] += Q[r + '_' + p] * Q[r + '_pop'];
      }
      popTot += Q[r + '_pop'];
    }
    for (var p2 in nat) {
      Q[p2 + '_normalized'] = nat[p2] / popTot / 100;
      Q[p2 + '_poll'] = Math.round(nat[p2] / popTot);
    }
  };

  // spread a national swing over all regions. positive swings are blunted
  // by internal dissent: a divided party cannot capitalise on good news.
  BK.applySwings = function (Q) {
    var lp = Q.lp_swing || 0, np = Q.np_swing || 0;
    if (lp > 0) lp *= (1 - Q.dissent_percent / 150);
    for (var i = 0; i < Q.regions.length; i++) {
      var r = Q.regions[i];
      Q[r + '_lp'] += lp;
      Q[r + '_np'] += np;
    }
    Q.lp_swing = 0;
    Q.np_swing = 0;
  };

  // historical background for the economy: [inflation target, growth]
  // Approximate annual CPI inflation: 1970 ~14%, 1971 ~21%, 1972 ~8%, 1973 ~16%.
  // [inflation target, GDP growth target] by year; approximate historical figures
  BK.ECONOMY = {1970: [14, 3.8], 1971: [21, 5.4], 1972: [8, 5.4], 1973: [16, 8.9], 1974: [34, 3.6],
    1975: [7, 5.6], 1976: [9, 8.8], 1977: [10, 5.6], 1978: [7, 5.2], 1979: [17, 5.6], 1980: [18, 5.1],
    1981: [13, 3.4], 1982: [10, 3.6], 1983: [10, 1.9], 1984: [50, -7.3], 1985: [23, -7.3], 1986: [1, 3.4]};

  // Washington's baseline support for Marcos: Nixon and Ford, Carter's human-rights
  // policy, Reagan's embrace, then the slow abandonment of 1984-86.
  BK.usBaseline = function (Y) {
    if (Y <= 1976) return 72;
    if (Y <= 1980) return 58;
    if (Y <= 1983) return 80;
    if (Y == 1984) return 66;
    if (Y == 1985) return 52;
    return 40;
  };

  // months per turn: monthly in the crises, quarterly in the long martial-law years
  BK.turnMonths = function (Q) {
    if (Q.demo) return 3;
    if (!Q.martial_law) return 1;
    var d = Q.year * 100 + Q.month;
    return (d >= 197212 && d < 198306) ? 3 : 1;
  };
  BK.advance = function (Q) {
    var n = BK.turnMonths(Q);
    for (var i = 0; i < n; i++) BK.month(Q);
  };

  BK.addMonths = function (d, n) {
    var y = Math.floor(d / 100), m = d % 100 - 1 + n;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return y * 100 + m + 1;
  };
  BK.dateName = function (d) {
    return ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
      'October', 'November', 'December'][d % 100] + ' ' + Math.floor(d / 100);
  };

  // Called once, when martial law takes hold. Translates the open-politics
  // world of 1970-72 into the starting position of the long struggle.
  BK.startMartialLaw = function (Q) {
    if (Q.phase2) return;
    Q.phase2 = 1;
    Q.martial_law = 1;
    Q.ml_date = Q.year * 100 + Q.month;
    Q.regime_strength = BK.clamp(78 + (Q.afp_loyalty - 60) / 4 - (Q.resist_score - 45) / 3, 60, 92);
    Q.moderate_opposition = BK.clamp((Q.pro_democracy - 30) / 2 + Q.opposition_unity / 4 + (Q.escaped ? 5 : 0), 8, 45);
    Q.nd_mass_base = BK.clamp(8 + Q.student_mobilization / 6 + (Q.cpp_militancy - 40) / 5 + (Q.nd_prep || 0) / 3, 5, 40);
    Q.repression = 62;
    Q.military_reform = 0;
    Q.church_relation = BK.clamp(Q.church_relation, 10, 60);
    Q.us_pressure = 0;
    Q.detainees = 8000;
    Q.lp_org = BK.clamp(25 + (100 - Q.dissent_percent) / 5 + (Q.escaped ? 10 : 0) + (Q.lp_underground ? 5 : 0), 10, 60);
    Q.nd_cadres = BK.clamp(25 + (Q.nd_prep || 0) / 2 + (Q.escaped ? 10 : 0), 10, 70);
    Q.nd_unity = Q.nd_unity || 60;
    Q.marcos_health = 90;
    Q.regime_name = 'New Society';
    Q.np_machine = 16;
    Q.poll_watchers = 0;
    Q.press_strength = 5;
    Q.habeas_suspended = 1;
    Q.aquino_detained = Q.escaped ? 0 : 1;
    Q.diokno_detained = Q.escaped ? 0 : 1;
    if (Q.escaped && Q.campaign == 'lp') { Q.aquino_detained = 0; }
    BK.log(Q, 'Martial law. The long struggle begins.');
    BK.frontsInit(Q);
  };

  // People power: can the opposition bring the regime down?
  BK.peoplePower = function (Q) {
    var pp = Q.moderate_opposition * 0.35 + Q.church_relation * 0.2 + Q.military_reform * 0.2 +
      (100 - Q.us_backing_marcos) * 0.1 + Q.opposition_unity * 0.1 - Q.regime_strength * 0.15 +
      Q.nd_mass_base * 0.05 + (Q.nd_in_1986 ? 7 : 0) + (Q.cory_candidate ? 4 : 0) + (Q.namfrel_ok ? 3 : 0) +
      (Q.campaign == 'nd' ? -3 : 0);
    Q.pp_score = Math.round(pp);
    return Q.pp_score;
  };

  // Decide how the regime ends. kind: 'early' (a collapse before 1986) or 'snap'.
  BK.finalOutcome = function (Q, kind) {
    var pp = BK.peoplePower(Q);
    var threshold = ({early: 67, snap: 65, succession: 64, end: 65}[kind] || 65) + (Q.campaign == 'nd' ? 1.5 : 4) * (Q.difficulty || 0);
    var out;
    if (pp >= threshold) {
      if (Q.military_reform >= 70 && Q.moderate_opposition < 50) out = 'junta';
      else if (Q.nd_mass_base >= Q.moderate_opposition + 15 && Q.npa_strength >= 15000 && !Q.nd_in_1986) out = 'revolution';
      else out = 'transition';
    } else {
      if (Q.military_reform >= 65) out = 'junta';
      else if (Q.npa_strength >= 25000 && Q.nd_mass_base >= 60) out = 'civil_war';
      else out = 'survives';
    }
    Q.outcome = out;
    // translate into an ending for the campaign being played
    if (Q.campaign == 'lp') {
      if (out == 'transition') Q.ending = (Q.lp_org >= 45 && Q.opposition_unity >= 60) ? 'lp_restoration' : 'edsa';
      else if (out == 'revolution') Q.ending = 'lp_revolution';
      else if (out == 'junta') Q.ending = 'junta';
      else if (out == 'civil_war') Q.ending = 'long_war';
      else Q.ending = 'marcos_survives';
    } else {
      if (out == 'transition') Q.ending = Q.nd_in_1986 ? 'nd_coalition' : 'nd_sidelined';
      else if (out == 'revolution') Q.ending = 'nd_revolution';
      else if (out == 'junta') Q.ending = 'junta';
      else if (out == 'civil_war') Q.ending = 'nd_stalemate';
      else Q.ending = (Q.nd_mass_base < 15 && Q.nd_cadres < 20) ? 'nd_crushed' : 'nd_stalemate';
    }
    if (kind == 'early' && (out == 'transition' || out == 'revolution')) Q.early_fall = 1;
    Q.end_date = Q.year * 100 + Q.month;
    Q.end_date_disp = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Q.month] + ' ' + Q.year;
    return out;
  };

  // piecewise-linear historical baseline; points are [yyyymm, value]
  BK.path = function (pts, d) {
    var m = function (x) { return Math.floor(x / 100) * 12 + (x % 100); };
    var t = m(d);
    if (t <= m(pts[0][0])) return pts[0][1];
    for (var i = 1; i < pts.length; i++) {
      if (t <= m(pts[i][0])) {
        var t0 = m(pts[i - 1][0]), t1 = m(pts[i][0]);
        return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * (t - t0) / (t1 - t0);
      }
    }
    return pts[pts.length - 1][1];
  };
  // Where history would have taken each force; players push them above or below.
  BK.BASE = {
    moderate_opposition: [[197210, 22], [197601, 14], [197804, 24], [198101, 28], [198307, 30], [198602, 36]],
    church_relation: [[197210, 30], [197403, 38], [197801, 45], [198101, 50], [198307, 52], [198602, 56]],
    nd_mass_base: [[197210, 15], [197601, 22], [198001, 32], [198307, 42], [198602, 52]],
    opposition_unity: [[197210, 40], [197804, 45], [198101, 38], [198307, 42], [198512, 52]],
    military_reform: [[198112, 0], [198307, 10], [198503, 30], [198602, 42]],
    lp_org: [[197210, 30], [198307, 30], [198602, 40]],
    nd_cadres: [[197210, 35], [197712, 30], [198602, 45]]
  };
  BK.drift = function (Q, k, rate) {
    var d = Q.year * 100 + Q.month;
    var target = BK.path(BK.BASE[k], d);
    if (k == 'moderate_opposition' && Q.ninoy_dead) target += 30;
    if (k == 'church_relation' && Q.ninoy_dead) target += 18;
    if (k == 'opposition_unity' && Q.ninoy_dead) target += 10;
    if (k == 'military_reform' && Q.ninoy_dead) target += 5;
    // monthly turns (1983-86) give the player three times as many actions: pull harder
    var m = (Q.phase2 && BK.turnMonths(Q) == 1) ? 2.5 : 1;
    // History moves the baseline; what the player has built on top of it fades only slowly.
    var tk = k + '_tgt';
    var prev = (typeof Q[tk] === 'number') ? Q[tk] : target;
    var next = prev + (target - prev) * Math.min(1, 0.15 * m);
    Q[k] = next + (Q[k] - prev) * (1 - Math.min(0.5, rate * BK.DRIFT_KEEP * m));
    Q[tk] = next;
  };
  BK.DRIFT_KEEP = 0.5;


  // ---------------------------------------------------------------------------
  // The democratic branch: martial law was stopped, or never came.
  BK.ELECTIONS = [[197510, 'senate'], [197710, 'president'], [197910, 'senate'], [198110, 'president'],
    [198310, 'senate'], [198510, 'president'], [198710, 'senate'], [198910, 'president']];

  BK.startDemocracy = function (Q) {
    if (Q.demo) return;
    Q.demo = 1;
    Q.martial_law = 0;
    Q.habeas_suspended = 0;
    if (Q.lp_won_1973) {
      Q.gov_party = 'lp'; Q.president = Q.lp_candidate || 'Gerardo Roxas';
    } else {
      Q.gov_party = 'np'; Q.president = Q.parliamentary_path ? 'Ferdinand Marcos' : (Q.np_nominee || 'Gil Puyat');
    }
    Q.president_terms = 1;
    Q.gov_months = 0;
    Q.exec_title = Q.parliamentary_path ? 'Prime Minister' : 'President';
    Q.marcos_status = Q.marcos_ousted ? 'ousted' : ((Q.president == 'Ferdinand Marcos') ? 'power' : 'out');
    Q.democracy_health = BK.clamp(40 + (Q.pro_democracy - 50) / 2 + Q.military_constitutionalism / 4 +
      Q.press_strength / 10 - Q.ml_plan / 5 + (Q.marcos_ousted ? 10 : 0), 42, 80);
    Q.auth_threat = BK.clamp(Q.ml_plan * 0.5 + Q.afp_loyalty / 5 + (Q.president == 'Imelda Marcos' ? 15 : 0) +
      (Q.marcos_status == 'power' ? 25 : 0) - (Q.marcos_ousted ? 15 : 0), 5, 80);
    Q.gov_approval = 62;
    Q.nd_mass_base = BK.clamp(10 + Q.student_mobilization / 5 + (Q.cpp_militancy - 40) / 5, 5, 40);
    Q.nd_cadres = BK.clamp(30 + (Q.nd_prep || 0) / 3, 10, 70);
    Q.elec_i = 0;
    Q.next_elec_date = BK.ELECTIONS[0][0];
    Q.next_elec_type = BK.ELECTIONS[0][1];
    Q.coup_cooldown = 6;
    Q.marcos_health = 95;
    BK.updateDisplays(Q);
    BK.frontsInit(Q);
    BK.log(Q, Q.president + ' takes office. The Republic goes on.');
  };

  BK.monthDem = function (Q) {
    var Y = Q.year, d = Q.year * 100 + Q.month;
    var infl = Q.inflation, g = Q.economic_growth, diff = Q.difficulty || 0;
    Q.gov_months = (Q.gov_months || 0) + 1;
    // the government's standing: voters tire of any party that governs too long
    var appTarget = 53 - Q.gov_months / 12 * 1.8 - Math.max(0, infl - 10) * 0.6 + (g - 4) * 1.2;
    Q.gov_approval += (appTarget - Q.gov_approval) * 0.05;
    // the press and the officers drift back towards their habits
    Q.press_strength += (58 - Q.press_strength) * 0.02;
    Q.military_constitutionalism += (40 - Q.military_constitutionalism) * 0.012;
    if (Q.marcos_status == 'power') Q.afp_loyalty += (72 - Q.afp_loyalty) * 0.02;
    else Q.afp_loyalty += (45 - Q.afp_loyalty) * 0.02;
    // institutions
    var dhTarget = 48 + (Q.press_strength - 55) / 5 + (Q.military_constitutionalism - 40) / 4 -
      (Q.auth_threat - 35) / 4 - Q.npa_strength / 3000 - Math.max(0, infl - 12) / 2 +
      Math.min(5, Q.land_reform_level || 0) * 1.2 + (Q.coups_foiled ? 3 : 0) - Math.max(0, 40 - Q.gov_approval) / 3 -
      (Q.np_machine - 6) / 2 + (Q.peace_agreement ? 5 : 0) - 3 * diff;
    Q.democracy_health += (dhTarget - Q.democracy_health) * 0.04;
    // the authoritarian temptation
    var marcosFactor = 0;
    if (Q.marcos_status == 'out' && Q.marcos_health > 40) marcosFactor = Q.marcos_comeback ? 14 : 8;
    if (Q.marcos_status == 'power') marcosFactor = 26;
    var authTarget = 27 + marcosFactor + (Q.afp_loyalty - 45) / 2 + Q.npa_strength / 2500 + Q.mindanao_tension / 6 - 5 * (Q.coups_foiled || 0) +
      Math.max(0, 45 - Q.gov_approval) / 1.5 - (Q.military_constitutionalism - 40) / 2 - (Q.democracy_health - 50) / 3 +
      (Q.president == 'Imelda Marcos' ? 12 : 0) + 4 * diff;
    Q.auth_threat += (authTarget - Q.auth_threat) * 0.05 + (Math.random() - 0.5) * 1.5;
    // the legal left and the guerrillas
    Q.nd_mass_base += (18 + (100 - Q.democracy_health) / 5 + Math.max(0, infl - 10) / 2 - Q.nd_mass_base) * 0.03;
    var npaGrowth = 0.008 + Q.nd_mass_base / 8000 + Math.max(0, 55 - Q.democracy_health) / 2500 -
      Math.min(4, Q.land_reform_level || 0) / 400 - (Q.peace_talks ? 0.008 : 0);
    if (Q.fronts_on) BK.frontsTick(Q, npaGrowth);
    else {
      npaGrowth *= Math.max(0, 1 - Q.npa_strength / 32000);
      Q.npa_strength *= (1 + Math.max(-0.005, npaGrowth));
    }
    if (!Q.peace_agreement) Q.npa_strength = Math.max(Q.npa_strength, 400);
    Q.mindanao_tension += (35 - Q.mindanao_tension) * 0.02 - (Q.mindanao_peace ? 0.3 : 0);
    if (Y >= 1979) Q.marcos_health -= 0.5;
    if (Q.coup_cooldown > 0) Q.coup_cooldown -= 1;
    Q.coup_threshold = 57 + 5 * (Q.coups_foiled || 0);
    Q.inflation_mod = (Q.inflation_mod || 0) * 0.97;
    Q.growth_mod = (Q.growth_mod || 0) * 0.97;
    // patronage follows whoever holds Malacañang
    Q.np_machine += ((Q.gov_party == 'np' ? 12 : 4) - Q.np_machine) * 0.05;
    // voters punish or reward the governing party; old loyalties pull the rest back
    var swing = (Q.gov_party == 'lp' ? 1 : -1) * (Q.gov_approval - 50) * 0.3;
    for (var i = 0; i < Q.regions.length; i++) {
      var r = Q.regions[i];
      if (Q[r + '_lp0'] === undefined) { Q[r + '_lp0'] = Q[r + '_lp']; Q[r + '_np0'] = Q[r + '_np']; }
      Q[r + '_lp'] += (Q[r + '_lp0'] + swing - Q[r + '_lp']) * 0.04;
      Q[r + '_np'] += (Q[r + '_np0'] - swing - Q[r + '_np']) * 0.04;
      Q[r + '_other'] += (Q.nd_legal_party ? (Q.nd_mass_base - 25) / 400 : 0);
    }
    BK.applySwings(Q);
    BK.dissent(Q);
    if (Q.dissent_percent > 30) Q.lp_swing -= (Q.dissent_percent - 30) / 40;
    ['democracy_health', 'auth_threat', 'gov_approval', 'nd_mass_base', 'nd_cadres', 'marcos_health'].forEach(function (k) {
      Q[k] = BK.clamp(Q[k], 0, 100);
    });
  };

  // the end of the decade, in a democracy
  BK.demoOutcome = function (Q) {
    var dh = Q.democracy_health;
    if (Q.campaign == 'lp') {
      if (dh >= 68 && Q.auth_threat < 38) Q.ending = 'consolidated';
      else if (dh >= 46) Q.ending = 'fragile';
      else Q.ending = 'hollow';
    } else {
      if (Q.peace_agreement) Q.ending = 'nd_peace';
      else if (Q.nd_legal_party && Q.nd_mass_base >= 45 && (Q.nd_senators || 0) >= 1) Q.ending = 'nd_legal_power';
      else if (Q.npa_strength >= 12000 && dh < 48) Q.ending = 'nd_people_war';
      else Q.ending = 'nd_long_road';
    }
    Q.outcome = 'democracy';
    Q.end_date = Q.year * 100 + Q.month;
    Q.end_date_disp = BK.dateName(Q.end_date);
    return Q.ending;
  };


  // The end of the decade: the game's horizon, December 1989.
  BK.endOfDecade = function (Q) {
    if (Q.demo) return BK.demoOutcome(Q);
    var out = (Q.npa_strength >= 25000 && Q.nd_mass_base >= 45) ? 'civil_war' : 'survives';
    Q.outcome = out;
    if (Q.campaign == 'lp') Q.ending = out == 'civil_war' ? 'long_war' : 'marcos_survives';
    else Q.ending = (Q.nd_mass_base < 15 && Q.nd_cadres < 20) ? 'nd_crushed' : 'nd_stalemate';
    Q.end_date = Q.year * 100 + Q.month;
    Q.end_date_disp = BK.dateName(Q.end_date);
    return Q.ending;
  };

  // Does Ninoy survive his homecoming? Not certain either way.
  BK.ninoyFate = function (Q) {
    var p = 0.8 + (Q.ver_influence || 50) / 500 - (Q.ninoy_guarantee ? 0.45 : 0) -
      Math.max(0, 50 - Q.us_backing_marcos) / 200 - (Q.marcos_health < 50 ? 0 : 0.05);
    p = BK.clamp(p, 0.15, 0.95);
    Q.ninoy_killed = (Math.random() < p) ? 1 : 0;
    return Q.ninoy_killed;
  };

  // Who carries the Nacionalista banner in a democratic presidential election?
  BK.npNominee = function (Q) {
    if (Q.gov_party == 'np' && Q.president_terms < 2 && Q.president != 'Ferdinand Marcos') return Q.president;
    if (Q.marcos_status == 'power') return 'Ferdinand Marcos';
    if (Q.marcos_status == 'out' && Q.marcos_health > 45 && !Q.ban_marcos_passed && !Q.marcos_ousted &&
        Q.marcos_comeback) return 'Ferdinand Marcos';
    var names = ['Gil Puyat', 'Juan Ponce Enrile', 'Jose Roy', 'Salvador Laurel', 'Eduardo Cojuangco Jr.'];
    var used = Q.np_used || 0;
    Q.np_used = used + 1;
    return names[used % names.length];
  };

  // A national election in the democratic branch.
  BK.demElection = function (Q, type) {
    var lpBonus = (Q.gov_party == 'lp' ? 1 : -1) * (Q.gov_approval - 50) / 5 + (Q.lp_cand_bonus || 0);
    var v = BK.nationalVote(Q, lpBonus);
    // the legal left takes votes, mostly from the Liberals
    var nd = Q.nd_legal_party ? BK.clamp(2 + (Q.nd_mass_base - 20) / 4 + (Q.nd_own_candidate ? 3 : 0), 0, 25) : 0;
    if (Q.nd_backs_lp) { nd = 0; v.lp += 2; }
    var lp = v.lp - nd * 0.6, np = v.np - nd * 0.4;
    var tot = lp + np + v.other + nd;
    Q.el_lp = Math.round(1000 * lp / tot) / 10;
    Q.el_np = Math.round(1000 * np / tot) / 10;
    Q.el_nd = Math.round(1000 * nd / tot) / 10;
    Q.el_other = Math.round((100 - Q.el_lp - Q.el_np - Q.el_nd) * 10) / 10;
    if (type == 'senate') {
      var won = BK.senateSeats(Q.el_lp / (Q.el_lp + Q.el_np) * 100, 8);
      var ndWon = Q.el_nd >= 12 ? 1 : 0;
      if (ndWon) won = Math.max(0, won - 1);
      var lpUp = Math.round(Q.senate_lp / 3);
      Q.senate_lp = BK.clamp(Q.senate_lp - lpUp + won, 0, 24);
      Q.nd_senators = (Q.nd_senators || 0) + ndWon;
      Q.senate_other = Math.min(24 - Q.senate_lp, (Q.senate_other || 0) + ndWon);
      Q.senate_np = 24 - Q.senate_lp - Q.senate_other;
      Q.el_won = won;
      if (Q.gov_party == 'lp') Q.gov_approval += (won - 4);
      else Q.gov_approval += (4 - won);
    } else {
      var lpWins = Q.el_lp > Q.el_np;
      var newParty = lpWins ? 'lp' : 'np';
      var newPres = lpWins ? Q.lp_pres_candidate : Q.np_pres_candidate;
      Q.president_terms = (newPres == Q.president) ? Q.president_terms + 1 : 1;
      Q.prev_president = Q.president;
      Q.president = newPres;
      Q.power_changed = (newParty != Q.gov_party) ? 1 : 0;
      if (newParty != Q.gov_party) Q.gov_months = 0;
      Q.gov_party = newParty;
      Q.gov_approval = Math.max(Q.gov_approval, 55);
      Q.lp_won_last = lpWins ? 1 : 0;
      var house = BK.houseSeats(Q, lpBonus, 110);
      Q.house_lp = house.lp; Q.house_np = house.np; Q.house_other = house.other;
      if (newPres == 'Ferdinand Marcos') { Q.marcos_status = 'power'; Q.auth_threat += 20; Q.democracy_health -= 6; }
      else if (Q.marcos_status == 'power') { Q.marcos_status = 'out'; }
    }
    BK.log(Q, (type == 'senate' ? 'Senate elections' : 'Presidential election') + ': LP ' + Q.el_lp + '%, NP ' + Q.el_np + '%' +
      (Q.el_nd ? ', left ' + Q.el_nd + '%' : '') + (type == 'senate' ? '' : '. ' + Q.president + ' is elected.'));
    // schedule the next one
    Q.elec_i += 1;
    if (Q.elec_i < BK.ELECTIONS.length) {
      Q.next_elec_date = BK.ELECTIONS[Q.elec_i][0];
      Q.next_elec_type = BK.ELECTIONS[Q.elec_i][1];
    } else {
      Q.next_elec_date = 999999;
    }
    Q.lp_cand_bonus = 0; Q.nd_own_candidate = 0; Q.nd_backs_lp = 0;
  };

  // One month under the dictatorship.
  BK.monthML = function (Q) {
    var Y = Q.year, d = Q.year * 100 + Q.month;
    var infl = Q.inflation, g = Q.economic_growth;
    // Washington: lobbying wears off slowly
    Q.us_pressure = (Q.us_pressure || 0) * 0.98;
    Q.us_backing_marcos += (BK.usBaseline(Y) + Q.us_pressure - (Q.wash_bonus || 0) - Q.us_backing_marcos) * 0.08;
    // repression: tracks the perceived threat, restrained by foreign opinion
    var repTarget = 35 + Q.npa_strength / 1500 + Q.nd_mass_base / 8 + Q.moderate_opposition / 12 -
      (100 - Q.us_backing_marcos) / 8 + (Q.ver_influence - 40) / 4 - (d >= 198101 ? 8 : 0);
    Q.repression += (repTarget - Q.repression) * 0.05;
    Q.detainees = Math.round(Math.max(500, Q.detainees + (Q.repression - 45) * 20 - 60));
    // the slow forces of history, which players push for a while
    BK.drift(Q, 'moderate_opposition', 0.05);
    BK.drift(Q, 'church_relation', 0.04);
    BK.drift(Q, 'nd_mass_base', 0.04);
    BK.drift(Q, 'opposition_unity', 0.04);
    BK.drift(Q, 'lp_org', 0.03);
    BK.drift(Q, 'nd_cadres', 0.03);
    if (d >= 198201) BK.drift(Q, 'military_reform', 0.05);
    // economic pain feeds both oppositions
    Q.moderate_opposition += Math.max(0, infl - 15) / 500 + Math.max(0, 2 - g) / 120;
    Q.nd_mass_base += Math.max(0, infl - 10) / 600 + Math.max(0, 2 - g) / 100 + Q.repression / 3000 - (Q.nd_purge || 0) / 40;
    if (Q.nd_purge) Q.nd_purge = Math.max(0, Q.nd_purge - 0.3);
    // lasting effects of the movement's choices
    Q.nd_mass_base += 0.02 * (Q.ndf_stage || 0) + (Q.nd_line == 'legal' ? 0.04 : 0) + (Q.nd_line == 'insurrection' ? 0.015 : 0);
    if (Q.nd_line == 'legal') Q.left_relation = Math.min(100, Q.left_relation + 0.08);
    if (Q.nd_line == 'insurrection') Q.repression += 0.04;
    if (Q.unido) Q.opposition_unity += 0.02;
    // the New People's Army: from hundreds in 1972 to tens of thousands by 1985
    var npaGrowth = 0.016 + Q.nd_mass_base / 5000 + Q.repression / 12000 + (Q.nd_cadres - 35) / 6000;
    // logistic ceiling: the NPA peaked at roughly 25,000 fighters in the mid-1980s
    if (Q.fronts_on) BK.frontsTick(Q, npaGrowth);
    else {
      npaGrowth *= Math.max(0, 1 - Q.npa_strength / 32000);
      Q.npa_strength *= (1 + Math.max(-0.02, npaGrowth));
      if (Q.npa_strength > 32000) Q.npa_strength -= (Q.npa_strength - 32000) * 0.1;
    }
    // Marcos's health (lupus, kidney disease) worsens from 1979
    if (Y >= 1979) Q.marcos_health -= 0.5 + (Q.regime_strength < 35 ? 0.2 : 0);
    BK.peoplePower(Q);
    Q.pp_needed = 65 + 4 * (Q.difficulty || 0);
    BK.palaceTick(Q);
    // the regime itself: consolidation, then decay
    var delta = (Y <= 1976 ? 0.08 : -0.06) + (g - 4) / 60 - Math.max(0, infl - 12) / 400 -
      (Q.moderate_opposition - 25) / 400 - (Q.nd_mass_base - 25) / 700 -
      Math.max(0, Q.church_relation - 45) / 400 - Math.max(0, 60 - Q.us_backing_marcos) / 400 -
      Q.military_reform / 500 - Math.max(0, 70 - Q.marcos_health) / 400;
    delta += 0.03 * (Q.difficulty || 0);
    Q.regime_strength += delta;
    Q.np_machine = BK.clamp(6 + Q.regime_strength / 7, 0, 20);
    Q.ml_pretext = BK.clamp(Q.npa_strength / 300 + Q.nd_mass_base / 2, 0, 100);
    ['regime_strength', 'moderate_opposition', 'nd_mass_base', 'repression', 'military_reform',
     'church_relation', 'us_backing_marcos', 'lp_org', 'nd_cadres', 'nd_unity', 'marcos_health', 'opposition_unity'].forEach(function (k) {
      Q[k] = BK.clamp(Q[k], 0, 100);
    });
  };

  // ---------- sandbox ----------
  BK.SB_ML = ['historical', 'never', 'certain (September 1972)'];
  BK.SB_US = {40: 'cool (40)', 0: 'historical', 85: 'unconditional (85)'};
  BK.SB_MIL = {60: 'constitutionalist', 0: 'historical', 20: 'loyal to Marcos'};
  BK.sandboxDisplay = function (Q) {
    Q.sb_diff_disp = ['easy', 'normal', 'hard'][(Q.difficulty || 0) + 1];
    Q.sb_ml_disp = BK.SB_ML[Q.sandbox_ml || 0];
    Q.sb_us_disp = BK.SB_US[Q.sandbox_us || 0];
    Q.sb_mil_disp = BK.SB_MIL[Q.sandbox_mil || 0];
    Q.sb_health_disp = Q.sandbox_health ? 'ailing from the start' : 'historical';
    Q.sb_funds_disp = '+' + (Q.sandbox_funds || 0);
    Q.sb_npa_disp = {0: 'historical (about 150 fighters)', 2000: 'strong (2,000 fighters)', 8000: 'very strong (8,000 fighters)',
      20000: 'a people\'s army (20,000 fighters)'}[Q.sandbox_npa || 0];
  };
  BK.sandboxApply = function (Q) {
    Q.resources += Q.sandbox_funds || 0;
    Q.donations += Math.floor((Q.sandbox_funds || 0) / 3);
    if (Q.sandbox_us) Q.us_backing_marcos = Q.sandbox_us;
    if (Q.sandbox_mil == 60) { Q.military_constitutionalism = 60; Q.afp_loyalty = 45; }
    if (Q.sandbox_mil == 20) { Q.military_constitutionalism = 20; Q.afp_loyalty = 80; }
    if (Q.sandbox_health) Q.marcos_health = 60;
    if (Q.sandbox_npa) {
      Q.npa_strength = Q.sandbox_npa;
      Q.nd_mass_base = Math.max(Q.nd_mass_base || 0, Math.min(60, 10 + Q.sandbox_npa / 500));
      Q.cpp_militancy = Math.min(100, (Q.cpp_militancy || 50) + 10);
    }
    if (Q.sandbox_ml == 1) Q.ml_plan = Math.min(Q.ml_plan, 25);
    BK.log(Q, 'Sandbox mode: custom starting conditions.');
  };
  BK.sandboxTool = function (Q, k, d) {
    Q[k] = (Q[k] || 0) + d;
    BK.clampAll(Q);
    if (k == 'npa_strength') { Q.npa_strength = BK.clamp(Q.npa_strength, 0, 50000); BK.frontsReconcile(Q); BK.frontsDisplay(Q); }
    if (k == 'resources' && Q.resources < 0) Q.resources = 0;
    if (['nd_mass_base', 'regime_strength', 'democracy_health', 'auth_threat', 'marcos_health', 'gov_approval'].indexOf(k) >= 0)
      Q[k] = BK.clamp(Q[k], 0, 100);
    BK.updateDisplays(Q);
    BK.sandboxSummary(Q);
  };
  BK.sandboxSummary = function (Q) {
    var r = function (k) { return Math.round(Q[k] || 0); };
    Q.sbt1 = (!Q.demo && !Q.martial_law) ? 'Martial law plot: ' + r('ml_plan') + '% · Marcos\'s approval: ' + r('marcos_approval') : '';
    Q.sbt2 = Q.martial_law ? 'Regime strength: ' + r('regime_strength') + ' · Opposition unity: ' + r('opposition_unity') +
      ' · Marcos\'s health: ' + r('marcos_health') : '';
    Q.sbt3 = Q.demo ? 'Democracy: ' + r('democracy_health') + ' · Authoritarian threat: ' + r('auth_threat') +
      ' (a coup becomes possible at ' + r('coup_threshold') + ') · Government approval: ' + r('gov_approval') : '';
    Q.sbt4 = 'US support for Marcos: ' + r('us_backing_marcos') + ' · AFP loyalty to Marcos: ' + r('afp_loyalty') +
      ' · New People\'s Army: ' + r('npa_strength') + ' fighters · Mass movement: ' + r('nd_mass_base');
  };

  BK.month = function (Q) {
    var Y = Q.year, M = Q.month;
    // ---------- dates ----------
    Q.time += 1;
    Q.month_actions = 0;
    Q.month += 1;
    if (Q.month >= 13) {
      Q.month = 1;
      Q.year += 1;
      Q.resources += Q.donations;
      if (Q.dissent_percent < 10) Q.resources += 1;
      if (Q.dissent_percent > 35) Q.resources -= 1;
    }
    for (var i = 0; i < Q.timers.length; i++) {
      var t = Q.timers[i] + '_timer';
      if (Q[t] > 0) Q[t] -= 1;
    }
    BK.factionTick(Q);

    // ---------- economy ----------
    var base = BK.ECONOMY[Q.year] || [8, 4];
    if (Q.demo) base = [Math.min(base[0], 16) * 0.85, base[1] < 0 ? 1.5 : base[1]];
    var target = base[0] + (Q.inflation_mod || 0) + (Q.rice_crisis ? 3 : 0);
    Q.inflation += (target - Q.inflation) * 0.25;
    Q.economic_growth += (base[1] + (Q.growth_mod || 0) - Q.economic_growth) * 0.3;
    if (Q.year == 1970 && Q.month >= 3 && Q.peso_rate < 6.4) Q.peso_rate = Math.min(6.43, Q.peso_rate + 0.12);
    if (Q.year == 1972 && Q.month == 8 && Q.peso_rate < 6.7) Q.peso_rate = 6.78;

    Q.date = Q.year * 100 + Q.month;
    if (!Q.demo && Q.year >= 1983 && Q.month >= 10 && Q.peso_rate < 14) Q.peso_rate = 14.0;
    if (!Q.demo && Q.year == 1984 && Q.peso_rate < 18) Q.peso_rate += 0.35;
    if (Q.demo && Q.year >= 1983 && Q.peso_rate < 11) Q.peso_rate += 0.08;
    if (Q.year == 1975 && Q.peso_rate < 7.2) Q.peso_rate = 7.25;
    if (Q.year == 1980 && Q.peso_rate < 7.5) Q.peso_rate = 7.51;
    if (Q.demo) {
      BK.monthDem(Q);
      BK.clampAll(Q);
      BK.normalize(Q);
      if (!Q.poll_records) Q.poll_records = [];
      Q.poll_records.push({date: new Date(Q.year, Q.month - 1), lp: Q.lp_normalized * 100,
        np: Q.np_normalized * 100, other: Q.other_normalized * 100});
      BK.updateDisplays(Q);
      return;
    }
    if (Q.phase2) {
      BK.monthML(Q);
      BK.clampAll(Q);
      if (!Q.ml_records) Q.ml_records = [];
      Q.ml_records.push({date: new Date(Q.year, Q.month - 1), regime: Q.regime_strength,
        moderates: Q.moderate_opposition, nd: Q.nd_mass_base});
      BK.updateDisplays(Q);
      return;
    }

    // ---------- public mood ----------
    var infl = Q.inflation;
    if (infl > 12) {
      Q.marcos_approval -= (infl - 12) / 20;
      Q.student_radicalism += (infl - 12) / 30;
    }
    Q.marcos_approval += (50 - Q.marcos_approval) * 0.04 + Q.np_machine / 40;
    // government spending and propaganda
    Q.marcos_approval += Q.imelda_influence / 200 - 0.15;

    // radicalism drifts toward a function of inflation and repression
    Q.student_radicalism += ((Q.habeas_suspended ? 8 : 0) + (Q.cpp_militancy - 40) / 10) / 10;
    Q.student_mobilization += (Q.student_radicalism - Q.student_mobilization) * 0.05;

    // the communist insurgency
    var growth = 0.025 + Q.cpp_militancy / 2000 + Math.max(0, infl - 10) / 800 - (Q.land_reform_level || 0) / 200;
    growth *= Math.max(0, 1 - Q.npa_strength / 32000);
    Q.npa_strength *= (1 + growth);
    Q.cpp_militancy += (Q.student_radicalism - 40) / 60;

    // the pretext: how disordered and threatened the country appears
    var pretextTarget = 8 + Q.npa_strength / 40 + Q.student_radicalism / 5 + Q.cpp_militancy / 6 +
      Math.max(0, infl - 8) / 2 + Q.mindanao_tension / 8 + (Q.bombings || 0) * 3 - Q.press_strength / 15;
    Q.ml_pretext += (pretextTarget - Q.ml_pretext) * 0.2;

    // democracy as an idea. It erodes with disorder and inflation and is
    // sustained by a free press and a credible opposition.
    Q.pro_democracy += (Q.press_strength - 50) / 100 - (Q.ml_pretext - 30) / 60 -
      Math.max(0, infl - 15) / 30 + (Q.opposition_unity - 40) / 120 + (Q.ml_exposed / 200);

    // ---------- the AFP ----------
    // Marcos packed the officer corps with loyalists, many of them Ilocanos.
    Q.afp_loyalty += 0.25 + Q.ver_influence / 300 + Q.enrile_influence / 400 - Q.military_constitutionalism / 400;
    Q.military_constitutionalism -= 0.15 + (Q.afp_loyalty - 50) / 200;

    // ---------- the plan ----------
    var yearPush = {1970: 0.4, 1971: 0.9, 1972: 1.5, 1973: 1.9}[Q.year] || 2;
    var motive = 0;
    if (Q.year >= 1972 && !Q.parliamentary_passed) motive += 0.6;
    if (Q.year >= 1973 && !Q.parliamentary_passed) motive += 0.6;
    if (Q.ban_marcos_passed) motive += 0.8;
    var push = yearPush + motive + Q.ml_pretext / 45 + (Q.afp_loyalty - 50) / 40 +
      (Q.us_backing_marcos - 50) / 60 + Q.enrile_influence / 160;
    var resist = Math.max(0, Q.pro_democracy - 50) / 25 + Q.military_constitutionalism / 70 +
      Q.ml_exposed / 70 + Q.opposition_unity / 140;
    Q.ml_plan += Math.max(-1, push - resist);
    Q.ml_plan += [-0.3, 0.15, 0.3][(Q.difficulty || 0) + 1];
    // exposure fades as the news cycle moves on
    Q.ml_exposed *= 0.94;
    // sandbox: the player decides whether the plot can succeed
    if (Q.sandbox && Q.sandbox_ml == 1) Q.ml_plan = Math.min(Q.ml_plan, 25);
    if (Q.sandbox && Q.sandbox_ml == 2 && Q.date >= 197206) Q.ml_plan = Math.max(Q.ml_plan, 95);

    // ---------- electoral drift ----------
    // unpopular governments lose ground, regardless of what the opposition does
    var drift = (50 - Q.marcos_approval) / 60;
    for (i = 0; i < Q.regions.length; i++) {
      var r = Q.regions[i];
      Q[r + '_np'] -= drift;
      Q[r + '_lp'] += drift * 0.7;
      Q[r + '_other'] += drift * 0.3;
    }
    BK.applySwings(Q);
    BK.dissent(Q);
    // dissent itself bleeds support
    if (Q.dissent_percent > 30) Q.lp_swing -= (Q.dissent_percent - 30) / 40;

    BK.clampAll(Q);
    BK.normalize(Q);

    // ---------- records ----------
    if (!Q.poll_records) Q.poll_records = [];
    Q.poll_records.push({date: new Date(Q.year, Q.month - 1), lp: Q.lp_normalized * 100,
      np: Q.np_normalized * 100, other: Q.other_normalized * 100});
    if (!Q.economic_records) Q.economic_records = [];
    Q.economic_records.push({date: new Date(Q.year, Q.month - 1), inflation: Q.inflation});
    BK.updateDisplays(Q);
  };

  // derived numbers for the sidebars
  BK.updateDisplays = function (Q) {
    Q.inflation_disp = (Q.inflation || 0).toFixed(1);
    Q.growth_disp = (Q.economic_growth || 0).toFixed(1);
    Q.peso_disp = (Q.peso_rate || 0).toFixed(2);
    Q.npa_disp = Math.round(Q.npa_strength / 10) * 10;
    Q.ml_plan_disp = Math.round(Q.ml_plan);
    Q.pro_democracy_disp = Math.round(Q.pro_democracy);
    Q.marcos_approval_disp = Math.round(Q.marcos_approval);
    Q.months_left = (1973 - Q.year) * 12 + (12 - Q.month);
    Q.date = Q.year * 100 + Q.month;
    if (Q.phase2) {
      Q.regime_disp = Math.round(Q.regime_strength);
      Q.moderates_disp = Math.round(Q.moderate_opposition);
      Q.nd_disp = Math.round(Q.nd_mass_base);
      Q.repression_disp = Math.round(Q.repression);
      Q.reform_disp = Math.round(Q.military_reform);
      Q.detainees_disp = Math.round(Q.detainees / 100) * 100;
      Q.turn_word = BK.turnMonths(Q) == 3 ? 'quarter' : 'month';
    } else if (Q.demo) {
      Q.turn_word = 'quarter';
      Q.gov_party_disp = Q.gov_party == 'lp' ? 'Liberal' : 'Nacionalista';
      Q.next_elec_disp = Q.next_elec_date < 999999 ? ((Q.next_elec_type == 'senate' ? 'Senate' : 'Presidential') + ', ' + BK.dateName(BK.addMonths(Q.next_elec_date, 1))) : 'none scheduled';
      Q.approval_disp = Math.round(Q.gov_approval);
    } else {
      Q.turn_word = 'month';
    }
    // the precision of our knowledge of the plot depends on our sources
    if (Q.intel >= 60) {
      Q.ml_plan_known = Q.ml_plan_disp + '%';
    } else if (Q.intel >= 30) {
      var lo = Math.max(0, Math.floor(Q.ml_plan / 20) * 20);
      Q.ml_plan_known = lo + '–' + (lo + 20) + '%';
    } else {
      Q.ml_plan_known = 'unknown';
    }
    BK.dissent(Q);
  };

  // The chance that the Republic survives an attempt at martial law.
  BK.resistance = function (Q) {
    var r = 0;
    r += Q.military_constitutionalism * 0.30;
    r += (100 - Q.afp_loyalty) * 0.15;
    r += Q.pro_democracy * 0.20;
    r += Q.opposition_unity * 0.10;
    r += Q.church_relation * 0.05;
    r += (100 - Q.us_backing_marcos) * 0.10;
    r += Q.ml_exposed * 0.10;
    r += Q.np_rebels * 0.05;
    r += Q.press_strength * 0.05;
    r -= Q.ml_pretext * 0.10;
    if (Q.vp_loyal_to_constitution) r += 4;
    Q.resistance = Math.round(r);
    return Q.resistance;
  };

  // national vote with fraud and machine effects. returns LP share (0-100)
  BK.nationalVote = function (Q, lpBonus) {
    BK.normalize(Q);
    var lp = Q.lp_normalized * 100 + (lpBonus || 0);
    var np = Q.np_normalized * 100;
    var other = Q.other_normalized * 100;
    // the administration machine: patronage, vote buying, terrorism
    var fraud = Math.max(0, Q.np_machine - Q.poll_watchers * 1.2) * 0.6;
    np += fraud;
    lp -= fraud * 0.7;
    other -= fraud * 0.3;
    var s = lp + np + other;
    return {lp: 100 * lp / s, np: 100 * np / s, other: 100 * Math.max(0, other) / s, fraud: fraud};
  };

  // at-large Senate elections: straight-ticket voting exaggerates the
  // winner's margin.
  BK.senateSeats = function (lpShare, seats) {
    var f = BK.clamp(0.5 + (lpShare / 100 - 0.5) * 2.3, 0, 1);
    return Math.round(f * seats);
  };

  // single-member House districts: cube-law style exaggeration per region
  BK.houseSeats = function (Q, lpBonus, total) {
    total = total || 110;
    var lpSeats = 0, otherSeats = 0;
    var fraud = Math.max(0, Q.np_machine - Q.poll_watchers * 1.2) * 0.6;
    for (var i = 0; i < Q.regions.length; i++) {
      var r = Q.regions[i];
      var seats = total * Q[r + '_pop'] / 100;
      var lp = Math.max(1, Q[r + '_lp'] + (lpBonus || 0) - fraud * 0.7);
      var np = Math.max(1, Q[r + '_np'] + fraud);
      var share = Math.pow(lp, 3) / (Math.pow(lp, 3) + Math.pow(np, 3));
      lpSeats += seats * share;
      otherSeats += seats * Q[r + '_other'] / 200;
    }
    lpSeats = Math.round(lpSeats);
    otherSeats = Math.round(otherSeats);
    return {lp: lpSeats, other: otherSeats, np: total - lpSeats - otherSeats};
  };

  BK.drawChamber = function (elementId, seats, size) {
    if (typeof d3 === 'undefined' || !d3.parliament) return;
    var el = document.getElementById(elementId);
    if (!el) return;
    var width = size || 420;
    var screenWidth = document.getElementById('content').offsetWidth;
    if (screenWidth < width + 50) width = screenWidth - 50;
    el.style.height = (width / 2) + 'px';
    el.style.width = width + 'px';
    var data = [];
    if (seats.lp) data.push({id: 'lp', legend: 'LP', name: 'Liberal', seats: seats.lp});
    if (seats.other) data.push({id: 'other', legend: 'Others', name: 'Others', seats: seats.other});
    if (seats.np) data.push({id: 'np', legend: 'NP', name: 'Nacionalista', seats: seats.np});
    var parliament = d3.parliament();
    parliament.width(width).height(width).innerRadiusCoef(0.4);
    parliament.enter.fromCenter(true).smallToBig(true);
    d3.select('#' + elementId).datum(data).call(parliament);
  };

  BK.drawPolls = function (elementId, Q) {
    if (typeof d3 === 'undefined' || !d3.linegraph || !Q.poll_records || Q.poll_records.length < 2) return;
    var el = document.getElementById(elementId);
    if (!el) return;
    var width = 480;
    var screenWidth = document.getElementById('content').offsetWidth;
    if (screenWidth < width + 50) width = screenWidth - 50;
    var recs = Q.poll_records.map(function (d) {
      return {date: new Date(d.date), lp: d.lp, np: d.np, other: d.other};
    });
    var lines = d3.linegraph(true, true, ['lp', 'np', 'other'],
      {lp: '#c8102e', np: '#1f4e9c', other: '#9a9a9a'},
      {lp: 'Liberal', np: 'Nacionalista', other: 'Others'});
    lines.width(width).height(320);
    d3.select('#' + elementId).datum(recs).call(lines);
  };

  BK.log = function (Q, text) {
    if (!Q.history) Q.history = [];
    var months = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    Q.history.push(months[Q.month] + ' ' + Q.year + ': ' + text);
  };

  // ===========================================================================
  // THE FRONTS: the people's war, region by region.
  // Each front has fighters (f_), a mass base (fb_), a stage (fs_) and the
  // army's pressure on it (fa_). The national npa_strength is their sum; any
  // direct change to npa_strength elsewhere is spread across the fronts.
  BK.FRONTS = [
    {id: 'cagayan', name: 'Cagayan Valley and the Cordillera', w: 0.34, afp: 50},
    {id: 'luzon', name: 'Central and Southern Luzon', w: 0.22, afp: 62},
    {id: 'bicol', name: 'Bicol', w: 0.10, afp: 45},
    {id: 'samar', name: 'Samar and the Eastern Visayas', w: 0.14, afp: 40},
    {id: 'negros', name: 'Negros and Panay', w: 0.08, afp: 42},
    {id: 'mindanao', name: 'Mindanao', w: 0.12, afp: 46}
  ];
  BK.STAGE_CAP = [300, 2200, 5000, 8500];
  BK.STAGE_NAME = ['no organised guerrillas', 'guerrilla zone', 'guerrilla base', 'regular companies'];
  BK.frontById = function (id) {
    for (var i = 0; i < BK.FRONTS.length; i++) if (BK.FRONTS[i].id == id) return BK.FRONTS[i];
    return BK.FRONTS[0];
  };
  // regional conditions that history brought: land grabs, the sugar crash, the war in Mindanao
  BK.frontMod = function (id, d) {
    if (id == 'mindanao') return d >= 197801 ? 10 + Math.min(10, (d - 197801) / 100 * 2) : 0;
    if (id == 'negros') return d >= 198401 ? 15 : (d >= 198001 ? 4 : 0);
    if (id == 'samar') return d >= 197601 ? 8 : 2;
    if (id == 'cagayan') return d >= 197601 ? 4 : 6; // the Chico dam fight in the Cordillera
    if (id == 'luzon') return -4; // closest to Manila and the army
    return 2;
  };
  BK.frontsInit = function (Q) {
    if (Q.fronts_on) return;
    Q.fronts_on = 1;
    var d = Q.year * 100 + Q.month, total = Math.max(150, Q.npa_strength || 150);
    BK.FRONTS.forEach(function (fr) {
      var f = Math.round(total * fr.w);
      Q['f_' + fr.id] = f;
      Q['fb_' + fr.id] = BK.clamp((Q.nd_mass_base || 15) + BK.frontMod(fr.id, d), 3, 90);
      Q['fs_' + fr.id] = f >= 2000 ? 2 : (f >= 40 ? 1 : 0);
      if (f >= 8000) Q['fs_' + fr.id] = 3;
      Q['fa_' + fr.id] = fr.afp;
    });
    Q.fronts_sum = BK.frontsTotal(Q);
    Q.npa_strength = Q.fronts_sum;
  };
  BK.frontsTotal = function (Q) {
    var s = 0;
    BK.FRONTS.forEach(function (fr) { s += Q['f_' + fr.id] || 0; });
    return s;
  };
  // spread a change in the national total over the fronts, in proportion to their size
  BK.frontsReconcile = function (Q) {
    if (!Q.fronts_on) return;
    var sum = BK.frontsTotal(Q), diff = (Q.npa_strength || 0) - (Q.fronts_sum || sum);
    if (Math.abs(diff) >= 1 && sum > 0) {
      BK.FRONTS.forEach(function (fr) {
        Q['f_' + fr.id] = Math.max(0, Q['f_' + fr.id] + diff * Q['f_' + fr.id] / sum);
      });
    }
    Q.fronts_sum = BK.frontsTotal(Q);
    Q.npa_strength = Q.fronts_sum;
  };
  // what a front needs to reach its next stage; '' if it can
  BK.frontNeed = function (Q, id) {
    var s = Q['fs_' + id], f = Q['f_' + id], b = Q['fb_' + id], need = [];
    if (s >= 3) return 'This front already fields regular companies.';
    if (s == 0 && f < 40) need.push('at least 40 fighters');
    if (s == 1) {
      if (f < 180) need.push('at least 180 fighters');
      if (b < 25) need.push('a mass base of 25');
    }
    if (s == 2) {
      if (f < 1500) need.push('at least 1,500 fighters');
      if (b < 42) need.push('a mass base of 42');
      if ((Q.nd_cadres || 0) < 35) need.push('35 party cadres nationally');
    }
    return need.length ? 'Needs ' + need.join(', ') + '.' : '';
  };
  BK.frontUp = function (Q, id) {
    if (BK.frontNeed(Q, id) !== '' || Q['fs_' + id] >= 3) return false;
    Q['fs_' + id] += 1;
    BK.log(Q, BK.frontById(id).name + ': ' + BK.STAGE_NAME[Q['fs_' + id]] + '.');
    return true;
  };
  // the monthly war
  BK.frontsTick = function (Q, rate) {
    if (!Q.fronts_on) return;
    BK.frontsReconcile(Q);
    var d = Q.year * 100 + Q.month;
    var afpBase = Q.demo ? 28 + (Q.afp_loyalty || 50) / 6 : 30 + (Q.regime_strength || 60) / 5;
    var line = Q.nd_line || '';
    BK.FRONTS.forEach(function (fr) {
      var id = fr.id, s = Q['fs_' + id], f = Q['f_' + id], b = Q['fb_' + id], a = Q['fa_' + id];
      var cap = BK.STAGE_CAP[s];
      var r = rate * (0.85 + b / 45) * (1.2 - a / 200);
      if (line == 'ppw') r *= 1.1;
      if (line == 'insurrection') r *= (id == 'mindanao' ? 1.3 : 0.9);
      if (line == 'legal') r *= 0.88;
      var room = Math.min(1 - f / cap, 1 - (Q.fronts_sum || 0) / (Q.demo ? 30000 : 40000));
      f = f * (1 + r * (room > 0 ? room : 0)) + (room < 0 ? room * f * 0.04 : 0);
      if (s >= 1) f = Math.max(f, 15);
      // the mass base follows the national movement, regional grievances and the guerrillas' presence
      var bt = (Q.nd_mass_base || 15) + BK.frontMod(id, d) + s * 4 - a / 12 + 4 + (Q['fbx_' + id] || 0);
      if (line == 'ppw') bt += 3;
      b += (bt - b) * 0.03;
      Q['fbx_' + id] = (Q['fbx_' + id] || 0) * 0.985;
      // the army goes where the guerrillas are
      var at = afpBase + f / 350 + s * 3 + (Q['fax_' + id] || 0);
      a += (at - a) * 0.06;
      Q['fax_' + id] = (Q['fax_' + id] || 0) * 0.95;
      // the regional committees act on their own, too
      var auto = Q.campaign == 'lp' ? 0.12 : 0.02;
      if (s < 3 && BK.frontNeed(Q, id) === '' && Math.random() < auto) { s += 1; Q['fs_' + id] = s; BK.log(Q, fr.name + ': ' + BK.STAGE_NAME[s] + '.'); }
      // a front that loses most of its fighters falls back a stage
      if (s >= 1 && f < BK.STAGE_CAP[s - 1] * 0.3) { s -= 1; BK.log(Q, fr.name + ': the guerrillas are pushed back.'); }
      Q['f_' + id] = f; Q['fb_' + id] = BK.clamp(b, 0, 100); Q['fa_' + id] = BK.clamp(a, 0, 100); Q['fs_' + id] = s;
    });
    Q.fronts_sum = BK.frontsTotal(Q);
    Q.npa_strength = Q.fronts_sum;
    Q.fronts_s3 = BK.FRONTS.filter(function (fr) { return Q['fs_' + fr.id] >= 3; }).length;
    Q.fronts_s2 = BK.FRONTS.filter(function (fr) { return Q['fs_' + fr.id] >= 2; }).length;
    // will the army launch an offensive?
    if ((Q.afp_off_cool || 0) > 0) Q.afp_off_cool -= 1;
    else if (!Q.afp_off_pending && Math.random() < 0.13) {
      var best = null, bv = -1;
      BK.FRONTS.forEach(function (fr) {
        var v = Q['f_' + fr.id] * (1 + Q['fs_' + fr.id]) * (0.7 + Math.random() * 0.6);
        if (v > bv) { bv = v; best = fr.id; }
      });
      if (best && Q['f_' + best] >= 150) { Q.afp_off_pending = 1; Q.afp_off_front = best; }
    }
    BK.frontsDisplay(Q);
  };
  BK.frontsDisplay = function (Q) {
    if (!Q.fronts_on) return;
    var rows = [];
    BK.FRONTS.forEach(function (fr) {
      var id = fr.id;
      Q['fd_' + id] = (Math.round(Q['f_' + id] / 10) * 10) + ' fighters, ' +
        BK.STAGE_NAME[Q['fs_' + id]] + ' · mass base ' + Math.round(Q['fb_' + id]) + ' · army pressure ' + Math.round(Q['fa_' + id]);
      rows.push(Q['fd_' + id]);
    });
    Q.fronts_disp = rows.join('<br>');
    if (Q.front_sel) {
      var id = Q.front_sel, fr = BK.frontById(id);
      Q.fr_name = fr.name;
      Q.fr_f = Math.round(Q['f_' + id]);
      Q.fr_b = Math.round(Q['fb_' + id]);
      Q.fr_a = Math.round(Q['fa_' + id]);
      Q.fr_stage = BK.STAGE_NAME[Q['fs_' + id]];
      Q.fr_s = Q['fs_' + id];
      Q.fr_cap = BK.STAGE_CAP[Q['fs_' + id]];
      Q.fr_need = BK.frontNeed(Q, id);
      Q.fr_can_up = (Q.fr_need === '' && Q.fr_s < 3) ? 1 : 0;
      Q.fr_next = Q.fr_s < 3 ? BK.STAGE_NAME[Q.fr_s + 1] : '';
    }
    Q.afp_off_name = Q.afp_off_front ? BK.frontById(Q.afp_off_front).name : '';
  };
  // the player's orders to a front. Returns nothing; sets fr_result.
  BK.frontAct = function (Q, act) {
    var id = Q.front_sel, s = Q['fs_' + id], f = Q['f_' + id], b = Q['fb_' + id], a = Q['fa_' + id];
    var res = '';
    if (act == 'expand') {
      var add = 25 + f * 0.05 * (b >= 25 ? 1 : 0.5);
      Q['f_' + id] = f + add; Q['fax_' + id] = (Q['fax_' + id] || 0) + 3;
      res = 'New squads are formed from the young men and women of the barrios: about ' + Math.round(add) + ' new fighters.';
    } else if (act == 'mass') {
      Q['fbx_' + id] = (Q['fbx_' + id] || 0) + 10; Q['fb_' + id] = BK.clamp(b + 5, 0, 100);
      Q.nd_mass_base += 0.6;
      res = 'Organising teams live in the barrios for months. Land rents and usury are cut by the people\'s own committees—the "minimum programme" of the agrarian revolution.';
    } else if (act == 'up') {
      if (BK.frontUp(Q, id)) {
        Q.nd_cadres -= s == 2 ? 3 : 1;
        res = s == 0 ? 'A guerrilla zone is declared: armed propaganda teams move from barrio to barrio.' :
          (s == 1 ? 'The zone becomes a guerrilla base, with its own organs of political power, schools and clinics.' :
          'The front consolidates its squads into regular companies able to fight the army in the field.');
      } else res = 'The front is not ready.';
    } else if (act == 'offensive') {
      var power = f * (1 + 0.35 * s) * (0.5 + b / 100) * (0.75 + Math.random() * 0.5);
      var army = a * 22 * (0.6 + (Q.demo ? (Q.afp_loyalty || 50) : (Q.regime_strength || 60)) / 100) * (0.75 + Math.random() * 0.5);
      if (power >= army) {
        var gain = 20 + f * 0.07;
        Q['f_' + id] = f + gain; Q['fax_' + id] = (Q['fax_' + id] || 0) + 8;
        if (Q.demo) { Q.auth_threat += 1; Q.democracy_health -= 0.5; } else { Q.regime_strength -= 1.2; }
        Q.nd_mass_base += 0.5; Q.repression += 1;
        res = 'The raid succeeds: an army detachment is overrun and its rifles carried off. About ' + Math.round(gain) + ' new fighters can be armed.';
        Q.fr_won = 1;
      } else {
        var loss = f * 0.14;
        Q['f_' + id] = f - loss; Q['fb_' + id] = BK.clamp(b - 4, 0, 100); Q['fax_' + id] = (Q['fax_' + id] || 0) + 4;
        res = 'The attack fails. The army was waiting. We lose about ' + Math.round(loss) + ' fighters, and the barrios that sheltered them are punished.';
        Q.fr_won = 0;
      }
    } else if (act == 'redeploy') {
      var big = null, bf = 0;
      BK.FRONTS.forEach(function (fr) { if (fr.id != id && Q['f_' + fr.id] > bf) { bf = Q['f_' + fr.id]; big = fr.id; } });
      if (big) {
        var mv = bf * 0.15;
        Q['f_' + big] -= mv; Q['f_' + id] = f + mv * 0.9;
        res = 'Veteran fighters from ' + BK.frontById(big).name + ' walk for weeks to reinforce this front: about ' + Math.round(mv) + ' of them arrive.';
      }
    }
    Q.fronts_sum = BK.frontsTotal(Q);
    Q.npa_strength = Q.fronts_sum;
    Q.fr_result = res;
    BK.frontsDisplay(Q);
  };
  // the army's offensive against a front: the player's response
  BK.afpOffensive = function (Q, resp) {
    var id = Q.afp_off_front, s = Q['fs_' + id], f = Q['f_' + id], b = Q['fb_' + id], a = Q['fa_' + id];
    var res = '';
    var power = f * (1 + 0.3 * s) * (0.5 + b / 100) * (0.7 + Math.random() * 0.6);
    var army = (a + 15) * 30 * (0.7 + Math.random() * 0.6);
    if (resp == 'fight') {
      if (power >= army) {
        Q['f_' + id] = f * 0.95; Q['fax_' + id] = (Q['fax_' + id] || 0) - 8; Q['fbx_' + id] = (Q['fbx_' + id] || 0) + 4;
        if (!Q.demo) Q.regime_strength -= 1.5;
        res = 'The guerrillas hold. The army\'s columns are ambushed on the trails and withdraw after weeks of losses. The barrios celebrate quietly.';
        Q.afp_off_won = 1;
      } else {
        Q['f_' + id] = f * 0.72; Q['fb_' + id] = BK.clamp(b - 8, 0, 100);
        if (s >= 2) Q['fs_' + id] = s - 1;
        res = 'We stood and fought, and we lost. Whole companies are broken up; the survivors scatter into the mountains.';
        Q.afp_off_won = 0;
      }
    } else if (resp == 'disperse') {
      Q['f_' + id] = f * 0.93; Q['fb_' + id] = BK.clamp(b - 6, 0, 100);
      res = 'The guerrillas break into small units and slip away. The army burns abandoned camps and punishes the barrios they leave behind.';
    } else if (resp == 'counter') {
      var other = null, of = -1;
      BK.FRONTS.forEach(function (fr) { if (fr.id != id && Q['fs_' + fr.id] >= 1 && Q['f_' + fr.id] > of) { of = Q['f_' + fr.id]; other = fr.id; } });
      Q['f_' + id] = f * 0.85; Q['fb_' + id] = BK.clamp(b - 4, 0, 100);
      if (other) { Q['f_' + other] *= 1.06; Q['fax_' + other] = (Q['fax_' + other] || 0) - 6; if (!Q.demo) Q.regime_strength -= 0.8; }
      res = 'While the army concentrates its battalions here, our units in ' + (other ? BK.frontById(other).name : 'other regions') + ' strike the garrisons left behind.';
    } else {
      // seen from outside: the army's offensive runs its course
      if (power >= army) { Q['f_' + id] = f * 0.95; res = 'After months of operations, the army declares victory and withdraws. The guerrillas return.'; }
      else { Q['f_' + id] = f * 0.8; Q['fb_' + id] = BK.clamp(b - 6, 0, 100); res = 'The offensive breaks up the guerrilla units in the region. Thousands of villagers are displaced.'; }
    }
    Q['fax_' + id] = (Q['fax_' + id] || 0) + 6;
    Q.afp_off_pending = 0;
    Q.afp_off_cool = 9 + Math.floor(Math.random() * 8);
    Q.fronts_sum = BK.frontsTotal(Q);
    Q.npa_strength = Q.fronts_sum;
    Q.afp_result = res;
    BK.frontsDisplay(Q);
  };
  // the strategic counteroffensive: can the NPA take power by force of arms?
  BK.counterChance = function (Q) {
    var power = 0;
    BK.FRONTS.forEach(function (fr) { power += Q['f_' + fr.id] * (1 + 0.4 * Q['fs_' + fr.id]) * (0.5 + Q['fb_' + fr.id] / 100); });
    var army = (Q.regime_strength || 50) * 600 + (Q.afp_loyalty || 50) * 250 + (Q.us_backing_marcos || 50) * 200 - (Q.military_reform || 0) * 150;
    var p = BK.clamp((power / Math.max(1, army) - 0.95) * 0.55, 0.03, 0.75);
    p += (Q.nd_unity - 60) / 300 - 0.04 * (Q.difficulty || 0);
    if (Q.nd_line == 'insurrection') p += 0.06;
    if (Q.nd_line == 'legal') p -= 0.05;
    Q.counter_p = Math.round(BK.clamp(p, 0.02, 0.9) * 100);
    return Q.counter_p;
  };

  // ===========================================================================
  // MALACAÑANG MOVES: the regime is not a backdrop. Every few months the palace
  // looks at who threatens it most and acts against them.
  BK.PALACE = ['arrests', 'coopt', 'referendum', 'cronies', 'washington', 'paramilitary', 'hamlet', 'dpa', 'spectacle', 'concession'];
  BK.palaceTick = function (Q) {
    if (Q.palace_move || Q.game_over) return;
    if ((Q.palace_cool || 0) > 0) { Q.palace_cool -= 1; return; }
    var d = Q.year * 100 + Q.month;
    var tLP = Q.moderate_opposition + Q.opposition_unity / 2 + Q.lp_org / 2 + Q.church_relation / 4;
    var tND = Q.nd_mass_base * 1.2 + Q.npa_strength / 700 + Q.nd_cadres / 2;
    var w = {
      arrests: 1.2 + Math.max(tLP, tND) / 35,
      coopt: 0.8 + Q.opposition_unity / 35 + Q.moderate_opposition / 60,
      referendum: (d < 198101) ? 1.2 : (d < 198501 ? 0.4 : 0),
      cronies: d >= 197501 ? 1 : 0,
      washington: 0.6 + (Q.us_backing_marcos < 55 ? 1.6 : 0),
      paramilitary: Q.fronts_on ? Q.npa_strength / 5000 : 0,
      hamlet: (d >= 197601 && Q.fronts_on) ? Q.npa_strength / 8000 : 0,
      dpa: (d >= 197801) ? Q.nd_cadres / 45 : 0,
      spectacle: d < 198201 ? 0.9 : 0.2,
      concession: Q.regime_strength < 50 ? 1.6 : 0.25
    };
    var tot = 0, k;
    for (k in w) { if (d < (Q['pm_' + k + '_until'] || 0)) w[k] = 0; tot += w[k]; }
    if (tot <= 0) return;
    var r = Math.random() * tot;
    for (k in w) { r -= w[k]; if (r <= 0) break; }
    Q.palace_move = k;
    Q.palace_target = tLP >= tND ? 'lp' : 'nd';
    Q['pm_' + k + '_until'] = BK.addMonths(d, k == 'spectacle' ? 14 : (['arrests', 'coopt', 'washington'].indexOf(k) >= 0 ? 30 : 24));
    Q.palace_cool = 4 + Math.floor(Math.random() * 4);
    if (k == 'paramilitary' || k == 'hamlet') {
      var best = null, bv = -1;
      BK.FRONTS.forEach(function (fr) { var v = Q['f_' + fr.id] * (0.7 + Math.random() * 0.6); if (v > bv) { bv = v; best = fr.id; } });
      Q.pm_front = best;
      Q.pm_front_name = BK.frontById(best).name;
    }
  };

  // ===========================================================================
  // FACTION DEMANDS: the angriest faction asks for something.
  BK.FNAMES = {old_guard: 'the Old Guard', young_turks: 'the Young Turks', libertarians: 'the civil libertarians',
    visayan: 'the Visayan bloc', central: 'the central leadership', urban: 'the urban organisers',
    mindanao_c: 'the Mindanao Commission', legal: 'the legal organisers'};
  BK.factionTick = function (Q) {
    if (Q.fdemand || Q.game_over || (Q.time || 0) < 4 || !Q.factions) return;
    if ((Q.fdemand_cool || 0) > 0) { Q.fdemand_cool -= 1; return; }
    var best = null, bd = 0;
    Q.factions.forEach(function (f) {
      var d = (Q[f + '_dissent'] || 0) * (0.8 + Math.random() * 0.4);
      if (d > bd) { bd = d; best = f; }
    });
    if (!best || Q[best + '_dissent'] < 22 || Math.random() > (Q.demo ? 0.2 : 0.28)) return;
    Q.fdemand = best;
    Q.fd_era = Q.phase2 ? 'ml' : (Q.demo ? 'dem' : 'pre');
    Q.fdemand_cool = 9;
    BK.factionDisplay(Q);
  };
  BK.factionDisplay = function (Q) {
    if (!Q.fdemand) return;
    var n = BK.FNAMES[Q.fdemand] || 'a faction';
    Q.fd_name = n;
    Q.fd_name_cap = n.charAt(0).toUpperCase() + n.slice(1);
    Q.fd_dissent = Math.round(Q[Q.fdemand + '_dissent'] || 0);
  };
  BK.factionRefuse = function (Q) {
    var f = Q.fdemand;
    Q.fd_walkout = 0;
    if ((Q[f + '_dissent'] || 0) >= 40) {
      Q.fd_walkout = 1;
      Q[f + '_strength'] = Math.max(5, Q[f + '_strength'] * 0.6);
      Q[f + '_dissent'] = 15;
      if (Q.campaign == 'lp') {
        if (Q.phase2) { Q.lp_org -= 6; Q.opposition_unity -= 3; }
        else { Q.lp_swing -= 1.5; Q.resources -= 1; }
      } else {
        Q.nd_cadres -= 5; Q.nd_unity -= 6; Q.npa_strength *= 0.97;
      }
      BK.log(Q, BK.FNAMES[f] + ' walk out.');
    } else {
      Q[f + '_dissent'] += 8;
      Q.factions.forEach(function (g) { if (g != f) Q[g + '_dissent'] = Math.max(0, Q[g + '_dissent'] - 2); });
    }
    Q.fdemand = '';
    BK.dissent(Q);
  };

  root.BK = BK;
  if (typeof module !== 'undefined' && module.exports) module.exports = BK;
})(typeof window !== 'undefined' ? window : this);
