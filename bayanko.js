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
  BK.ECONOMY = {1970: [14, 3.8], 1971: [21, 5.4], 1972: [8, 5.4], 1973: [16, 8.9], 1974: [30, 3.6]};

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

    // ---------- economy ----------
    var base = BK.ECONOMY[Q.year] || [10, 4];
    var target = base[0] + (Q.inflation_mod || 0) + (Q.rice_crisis ? 3 : 0);
    Q.inflation += (target - Q.inflation) * 0.25;
    Q.economic_growth += (base[1] + (Q.growth_mod || 0) - Q.economic_growth) * 0.3;
    if (Q.year == 1970 && Q.month >= 3 && Q.peso_rate < 6.4) Q.peso_rate = Math.min(6.43, Q.peso_rate + 0.12);
    if (Q.year == 1972 && Q.month == 8 && Q.peso_rate < 6.7) Q.peso_rate = 6.78;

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

  root.BK = BK;
  if (typeof module !== 'undefined' && module.exports) module.exports = BK;
})(typeof window !== 'undefined' ? window : this);
