/*
 * NStock + POS Client-Side Mock API & localStorage Persistence Engine
 * Replaces the Python/Flask + SQLite backend so the entire prototype runs
 * 100% in the browser (both via file:// and static web servers/hosts).
 */
(() => {
  const DB_KEY = 'nstock_prototype_db_v1';
  const SESSION_KEY = 'nstock_prototype_session_v1';
  const REV_KEY = 'nstock_prototype_rev_v1';
  const PREFS_KEY = 'nstock_ui_prefs';

  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const EXTRA_TABLES = {
    data_imports: {
      c: ['id', 'date', 'type', 'filename', 'rows_imported', 'status', 'by'],
      r: [
        [1, '2026-12-14 08:33', 'Historical Sales', 'sales_transactions_2026.csv', 2628, 'Completed', 'System']
      ]
    }
  };

  // Fallback in-memory storage if browser blocks localStorage (e.g. strict file:// privacy mode)
  const memStore = new Map();
  function storageGet(k) {
    try { return localStorage.getItem(k); } catch { return memStore.get(k) ?? null; }
  }
  function storageSet(k, v) {
    try { localStorage.setItem(k, v); } catch { memStore.set(k, String(v)); }
  }
  function storageRemove(k) {
    try { localStorage.removeItem(k); } catch { memStore.delete(k); }
  }

  function getUiPrefs() {
    try {
      const raw = storageGet(PREFS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function nowDateTimeSec() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function toDateStr(s) {
    return String(s || '').slice(0, 10);
  }

  function toDateTimeMin(s) {
    return String(s || '').replace('T', ' ').slice(0, 16);
  }

  function toDateTimeSec(s) {
    const clean = String(s || '').replace('T', ' ');
    return clean.length >= 19 ? clean.slice(0, 19) : (clean.length === 16 ? clean + ':00' : clean);
  }

  function addDaysISO(iso, delta) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + delta));
    return dt.toISOString().slice(0, 10);
  }

  function dayOfWeekISO(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sun .. 6 = Sat
  }

  function formatShortMonthDay(iso) {
    const [, m, d] = iso.split('-').map(Number);
    return `${MONTHS_SHORT[(m || 1) - 1]} ${d}`;
  }

  function round2(n) { return Math.round(Number(n || 0) * 100) / 100; }
  function round4(n) { return Math.round(Number(n || 0) * 10000) / 10000; }
  function round1(n) { return Math.round(Number(n || 0) * 10) / 10; }

  function nextId(arr) {
    let max = 0;
    for (let i = 0; i < arr.length; i++) {
      const id = Number(arr[i].id) || 0;
      if (id > max) max = id;
    }
    return max + 1;
  }

  function randomHex(len = 16) {
    let out = '';
    for (let i = 0; i < len; i++) out += Math.floor(Math.random() * 16).toString(16);
    return out;
  }

  function hydrate(compactObj) {
    const db = {};
    const source = { ...EXTRA_TABLES, ...(window.NSTOCK_SEED || {}), ...(compactObj || {}) };
    for (const [table, spec] of Object.entries(source)) {
      const cols = spec.c || [];
      const rows = spec.r || [];
      db[table] = rows.map(r => {
        const obj = {};
        for (let i = 0; i < cols.length; i++) obj[cols[i]] = r[i];
        return obj;
      });
    }
    return db;
  }

  function dehydrate(db) {
    const seed = { ...EXTRA_TABLES, ...(window.NSTOCK_SEED || {}) };
    const out = {};
    for (const [table, rows] of Object.entries(db)) {
      const cols = seed[table]?.c || (rows[0] ? Object.keys(rows[0]) : []);
      out[table] = {
        c: cols,
        r: rows.map(row => cols.map(col => (row[col] === undefined ? null : row[col])))
      };
    }
    return out;
  }

  let cachedDB = null;
  let cachedRev = null;

  function getDB() {
    const currentRev = storageGet(REV_KEY);
    if (cachedDB && cachedRev === currentRev) return cachedDB;

    const raw = storageGet(DB_KEY);
    if (raw) {
      try {
        cachedDB = hydrate(JSON.parse(raw));
        cachedRev = currentRev;
        return cachedDB;
      } catch (e) {
        console.warn('Corrupt localStorage DB, re-seeding from NSTOCK_SEED:', e);
      }
    }
    cachedDB = hydrate(null);
    commitDB(cachedDB, false);
    return cachedDB;
  }

  function commitDB(db, notifySameTab = false) {
    const rev = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    storageSet(DB_KEY, JSON.stringify(dehydrate(db)));
    storageSet(REV_KEY, rev);
    cachedDB = db;
    cachedRev = rev;
    if (notifySameTab) {
      window.dispatchEvent(new CustomEvent('nstock:sync'));
    }
  }

  function resetDB() {
    cachedDB = hydrate(null);
    commitDB(cachedDB, true);
    return cachedDB;
  }

  // Listen for cross-tab mutations (e.g., POS Terminal sale updating NStock Dashboard live)
  window.addEventListener('storage', e => {
    if (e.key === REV_KEY || e.key === DB_KEY) {
      cachedDB = null;
      cachedRev = null;
      if (window.NS && typeof window.NS.refreshNavBadges === 'function') {
        window.NS.refreshNavBadges();
      }
      window.dispatchEvent(new CustomEvent('nstock:sync'));
    }
  });

  function getSession() {
    try {
      const raw = storageGet(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setSession(sess) {
    if (!sess) storageRemove(SESSION_KEY);
    else storageSet(SESSION_KEY, JSON.stringify(sess));
  }

  function stockStatus(qty, minLvl, maxLvl) {
    if (qty < minLvl) return ['low', 'Low Stock'];
    if (maxLvl !== null && maxLvl !== undefined && maxLvl !== '' && qty > Number(maxLvl)) {
      return ['high', 'High Stock'];
    }
    return ['normal', 'Normal'];
  }

  function getUserDict(db, u) {
    if (!u) return null;
    const role = db.roles.find(r => r.id === u.role_id);
    return {
      id: u.id,
      username: u.username,
      full_name: u.full_name,
      email: u.email,
      role: role ? role.name : '',
      role_id: u.role_id,
      status: u.status,
      can_use_pos: Boolean(u.can_use_pos)
    };
  }

  function getCurrentUser(db) {
    const sess = getSession();
    if (!sess || !sess.user_id) return null;
    const u = db.users.find(x => x.id === Number(sess.user_id));
    if (!u || u.status !== 'Active') return null;
    return u;
  }

  function logActivity(db, user, category, action) {
    db.activity_logs.push({
      id: nextId(db.activity_logs),
      user_id: user ? user.id : null,
      actor_name: user ? user.full_name : 'System',
      category,
      action,
      created_at: nowDateTimeSec()
    });
  }

  function latestActiveDate(db) {
    let maxD = '';
    for (const tx of db.sales_transactions) {
      if (tx.status === 'Completed') {
        const d = toDateStr(tx.transaction_date);
        if (d > maxD) maxD = d;
      }
    }
    return maxD || null;
  }

  function applyPosConsumption(db, tx, txItems, user) {
    if (tx.inventory_deducted) return;
    const prefs = getUiPrefs();
    const lowStockAlertsOn = String(prefs.lowStockAlerts ?? 'true') !== 'false';

    for (const item of txItems) {
      const recipe = db.recipes.find(r => r.product_id === item.product_id);
      if (!recipe || recipe.yield_qty <= 0) continue;
      const scale = item.quantity / recipe.yield_qty;
      const rIngs = db.recipe_ingredients.filter(ri => ri.recipe_id === recipe.id);
      const prod = db.products.find(p => p.id === item.product_id);

      for (const ri of rIngs) {
        const usedQty = round4(ri.qty_required * scale);
        if (usedQty <= 0) continue;
        let inv = db.inventory.find(x => x.ingredient_id === ri.ingredient_id);
        if (!inv) {
          inv = { id: nextId(db.inventory), ingredient_id: ri.ingredient_id, current_qty: 0, last_updated: nowDateTimeSec() };
          db.inventory.push(inv);
        }
        const prevQty = round4(inv.current_qty);
        const newQty = round4(Math.max(0, prevQty - usedQty));
        inv.current_qty = newQty;
        inv.last_updated = nowDateTimeSec();

        db.inventory_movements.push({
          id: nextId(db.inventory_movements),
          ingredient_id: ri.ingredient_id,
          movement_type: 'POS Consumption',
          quantity: -usedQty,
          prev_qty: prevQty,
          new_qty: newQty,
          reason: `POS Sale ${tx.transaction_code} (${prod ? prod.name : 'Item'} x${Math.round(item.quantity)})`,
          reference_code: tx.transaction_code,
          recorded_by_id: user ? user.id : null,
          created_at: nowDateTimeSec()
        });

        const ing = db.ingredients.find(x => x.id === ri.ingredient_id);
        if (lowStockAlertsOn && ing && prevQty >= ing.min_stock_level && newQty < ing.min_stock_level) {
          db.notifications.push({
            id: nextId(db.notifications),
            category: 'Low-Stock Alerts',
            severity: 'critical',
            title: `Low Stock After POS Sale: ${ing.name}`,
            message: `${ing.name} dropped to ${newQty.toFixed(2)} ${ing.unit} (min ${ing.min_stock_level} ${ing.unit}).`,
            link: 'inventory.html',
            is_read: false,
            created_at: nowDateTimeSec()
          });
        }
      }
    }
    tx.inventory_deducted = true;
  }

  function reversePosConsumption(db, tx, user) {
    const existing = db.inventory_movements.find(
      m => m.reference_code === tx.transaction_code && m.movement_type === 'Void Reversal'
    );
    if (existing) return;

    const consumptions = db.inventory_movements.filter(
      m => m.reference_code === tx.transaction_code && m.movement_type === 'POS Consumption'
    );
    for (const c of consumptions) {
      const restoreQty = Math.abs(Number(c.quantity || 0));
      const inv = db.inventory.find(x => x.ingredient_id === c.ingredient_id);
      if (!inv) continue;
      const prevQty = round4(inv.current_qty);
      const newQty = round4(prevQty + restoreQty);
      inv.current_qty = newQty;
      inv.last_updated = nowDateTimeSec();

      db.inventory_movements.push({
        id: nextId(db.inventory_movements),
        ingredient_id: c.ingredient_id,
        movement_type: 'Void Reversal',
        quantity: restoreQty,
        prev_qty: prevQty,
        new_qty: newQty,
        reason: `Void reversal for ${tx.transaction_code}`,
        reference_code: tx.transaction_code,
        recorded_by_id: user ? user.id : null,
        created_at: nowDateTimeSec()
      });
    }
  }

  // Statistical Weighted Moving Average Forecast Port (matches backend/services/forecasting.py)
  function isPayday(iso) {
    const [, m, d] = iso.split('-').map(Number);
    return [14, 15, 16, 29, 30, 31].includes(d) || (m === 2 && d >= 27);
  }

  function isHoliday(iso) {
    const [, m, d] = iso.split('-').map(Number);
    const key = `${m}-${d}`;
    return new Set(['1-1', '4-9', '5-1', '6-12', '8-21', '11-1', '11-30', '12-8', '12-24', '12-25', '12-30', '12-31']).has(key);
  }

  function weightedAvg(vals) {
    if (!vals.length) return 0;
    let numSum = 0;
    let wSum = 0;
    for (let i = 0; i < vals.length; i++) {
      const w = i + 1;
      numSum += vals[i] * w;
      wSum += w;
    }
    return numSum / wSum;
  }

  function generateAndStoreForecast(db, horizonDays, user) {
    const baseDate = latestActiveDate(db) || todayISO();
    const targetDate = addDaysISO(baseDate, 1);

    const txDateMap = new Map();
    for (const tx of db.sales_transactions) {
      if (tx.status === 'Completed') txDateMap.set(tx.id, toDateStr(tx.transaction_date));
    }

    const dailyByProd = new Map();
    const allDates = new Set();
    for (const item of db.sales_items) {
      const d = txDateMap.get(item.transaction_id);
      if (!d) continue;
      allDates.add(d);
      let series = dailyByProd.get(item.product_id);
      if (!series) {
        series = new Map();
        dailyByProd.set(item.product_id, series);
      }
      series.set(d, (series.get(d) || 0) + Number(item.quantity || 0));
    }

    const totalDays = allDates.size;
    const insufficient = totalDays < 14;

    let mae = null, rmse = null, wape = null;
    if (totalDays >= 21) {
      const absErrs = [];
      const sqErrs = [];
      let actualSum = 0;
      for (let offset = 1; offset <= 14; offset++) {
        const evalD = addDaysISO(baseDate, -(offset - 1));
        for (const [, series] of dailyByProd.entries()) {
          const actual = series.get(evalD) || 0;
          const histSameDow = [];
          for (let k = 1; k <= 4; k++) {
            const dk = addDaysISO(evalD, -7 * k);
            if (series.has(dk)) histSameDow.push(series.get(dk));
          }
          const histRecent = [];
          for (let k = 1; k <= 7; k++) {
            histRecent.push(series.get(addDaysISO(evalD, -k)) || 0);
          }
          const pred = histSameDow.length ? weightedAvg(histSameDow) : weightedAvg(histRecent);
          const err = Math.abs(actual - pred);
          absErrs.push(err);
          sqErrs.push(err * err);
          actualSum += actual;
        }
      }
      if (absErrs.length) {
        const errSum = absErrs.reduce((a, b) => a + b, 0);
        const sqSum = sqErrs.reduce((a, b) => a + b, 0);
        mae = round2(errSum / absErrs.length);
        rmse = round2(Math.sqrt(sqSum / sqErrs.length));
        wape = actualSum > 0 ? round1((errSum / actualSum) * 100) : null;
      }
    }

    const fc = {
      id: nextId(db.forecasts),
      forecast_date: targetDate,
      horizon_days: horizonDays,
      method: 'Local Weighted Moving Average (Day-of-Week + Calendar Factors)',
      mae,
      rmse,
      wape,
      data_status: !insufficient ? 'Sufficient Historical Data' : 'Insufficient Data (< 14 days)',
      created_by_id: user ? user.id : null,
      created_at: nowDateTimeSec()
    };
    db.forecasts.push(fc);

    const dow = dayOfWeekISO(targetDate);
    const weekend = dow === 0 || dow === 6;
    const payday = isPayday(targetDate);
    const holiday = isHoliday(targetDate);
    const december = Number(targetDate.split('-')[1]) === 12;

    const activeProducts = db.products.filter(p => p.status === 'Active');
    const ingRequirements = new Map();

    for (const prod of activeProducts) {
      const series = dailyByProd.get(prod.id) || new Map();
      const recent7 = [];
      for (let k = 6; k >= 0; k--) recent7.push(series.get(addDaysISO(baseDate, -k)) || 0);
      const recentAvg = recent7.length ? round1(recent7.reduce((a, b) => a + b, 0) / 7) : 0;

      const sameDowVals = [];
      for (let k = 1; k <= 4; k++) {
        const dk = addDaysISO(targetDate, -7 * k);
        if (series.has(dk)) sameDowVals.push(series.get(dk));
      }
      const basePred = sameDowVals.length ? weightedAvg(sameDowVals) : weightedAvg(recent7);

      let mult = 1.0;
      const factors = [];
      if (weekend) { mult *= 1.12; factors.push('Weekend demand uplift (+12%)'); }
      if (payday) { mult *= 1.15; factors.push('Payday period uplift (+15%)'); }
      if (holiday) { mult *= 1.10; factors.push('Holiday calendar uplift (+10%)'); }
      else if (december) { mult *= 1.08; factors.push('December seasonal uplift (+8%)'); }

      if (recent7.length >= 4) {
        const firstHalf = (recent7[0] + recent7[1] + recent7[2]) / 3;
        const secondHalf = (recent7[4] + recent7[5] + recent7[6]) / 3;
        if (firstHalf > 0 && secondHalf < firstHalf * 0.85) {
          mult *= 0.92;
          factors.push('Recent 7-day softening trend (-8%)');
        } else if (firstHalf > 0 && secondHalf > firstHalf * 1.15) {
          mult *= 1.06;
          factors.push('Recent 7-day upward momentum (+6%)');
        }
      }
      if (!factors.length) factors.push('Normal weekday historical baseline');

      const predictedQty = Math.max(1, Math.round(basePred * mult * horizonDays));
      const confLabel = sameDowVals.length >= 3
        ? 'High (4+ weeks data)'
        : (!insufficient ? 'Moderate' : 'Low (Insufficient Data)');
      const explanation = `Projected ${predictedQty} ${prod.unit} based on weighted same-day average (${basePred.toFixed(1)}) adjusted for: ${factors.join(', ')}.`;

      db.forecast_details.push({
        id: nextId(db.forecast_details),
        forecast_id: fc.id,
        product_id: prod.id,
        predicted_qty: predictedQty,
        recent_avg_qty: recentAvg,
        confidence_label: confLabel,
        explanation,
        factors_json: JSON.stringify(factors)
      });

      const recipe = db.recipes.find(r => r.product_id === prod.id);
      if (recipe && recipe.yield_qty > 0) {
        const scale = predictedQty / recipe.yield_qty;
        const rIngs = db.recipe_ingredients.filter(ri => ri.recipe_id === recipe.id);
        for (const ri of rIngs) {
          ingRequirements.set(ri.ingredient_id, (ingRequirements.get(ri.ingredient_id) || 0) + ri.qty_required * scale);
        }
      }
    }

    // Replace Pending recommendations while preserving Approved/Modified/Rejected history
    db.replenishment_recommendations = db.replenishment_recommendations.filter(r => r.status !== 'Pending');

    for (const ing of db.ingredients) {
      const inv = db.inventory.find(x => x.ingredient_id === ing.id);
      const currentQty = round2(inv ? inv.current_qty : 0);
      const dailyNeed = round2(ingRequirements.get(ing.id) || 0);
      const threeDayNeed = round2(dailyNeed * 3);

      if (currentQty < ing.min_stock_level || currentQty < threeDayNeed) {
        const targetStock = Math.max(ing.min_stock_level * 1.5, threeDayNeed * 1.2);
        const recQty = Math.max(1, round1(targetStock - currentQty));
        const priority = (currentQty < ing.min_stock_level * 0.75 || currentQty < dailyNeed) ? 'High' : 'Medium';
        const restockD = priority === 'High' ? targetDate : addDaysISO(targetDate, 1);

        const factors = [];
        if (currentQty < ing.min_stock_level) {
          factors.push(`Current stock (${currentQty} ${ing.unit}) is below minimum (${ing.min_stock_level} ${ing.unit})`);
        }
        if (threeDayNeed > currentQty) {
          factors.push(`Projected 3-day recipe consumption (${threeDayNeed} ${ing.unit}) exceeds available stock`);
        }
        if (payday) factors.push('Upcoming payday period increases bread & pastry demand');
        if (weekend) factors.push('Weekend baking volume requires higher safety stock');

        const explanation = `Additional ${ing.name} (${recQty} ${ing.unit}) is recommended because current stock (${currentQty} ${ing.unit}) may not cover projected production requirements (${threeDayNeed} ${ing.unit} / 3 days).`;

        db.replenishment_recommendations.push({
          id: nextId(db.replenishment_recommendations),
          forecast_id: fc.id,
          ingredient_id: ing.id,
          current_stock: currentQty,
          forecasted_consumption: threeDayNeed,
          recommended_qty: recQty,
          restock_date: restockD,
          priority,
          status: 'Pending',
          explanation,
          factors_json: JSON.stringify(factors),
          reviewed_by_id: null,
          reviewed_at: null,
          remarks: '',
          created_at: nowDateTimeSec()
        });
      }
    }

    const prefs = getUiPrefs();
    if (String(prefs.forecastAlerts ?? 'true') !== 'false') {
      db.notifications.push({
        id: nextId(db.notifications),
        category: 'Forecast Updates',
        severity: 'info',
        title: `Local Forecast Generated for ${targetDate}`,
        message: `Updated demand estimates for ${activeProducts.length} products and refreshed replenishment suggestions.`,
        link: 'sales-report.html',
        is_read: false,
        created_at: nowDateTimeSec()
      });
    }

    return fc;
  }

  function txDict(db, t, includeItems = true, itemsByTx = null, userById = null, prodById = null) {
    const uMap = userById || new Map(db.users.map(u => [u.id, u]));
    const pMap = prodById || new Map(db.products.map(p => [p.id, p]));
    const cashier = t.cashier_id ? uMap.get(t.cashier_id) : null;
    const d = {
      id: t.id,
      code: t.transaction_code,
      source: t.source,
      subtotal: round2(t.subtotal),
      total_amount: round2(t.total_amount),
      payment_method: t.payment_method,
      amount_received: round2(t.amount_received),
      change_amount: round2(t.change_amount),
      status: t.status,
      void_reason: t.void_reason || '',
      cashier: cashier ? cashier.full_name : 'System',
      date: toDateTimeSec(t.transaction_date)
    };
    if (includeItems) {
      const rawItems = itemsByTx ? (itemsByTx.get(t.id) || []) : db.sales_items.filter(i => i.transaction_id === t.id);
      d.items = rawItems.map(i => {
        const prod = pMap.get(i.product_id);
        return {
          product_id: i.product_id,
          product: prod ? prod.name : '',
          quantity: i.quantity,
          unit_price: i.unit_price,
          line_total: i.line_total
        };
      });
    }
    return d;
  }

  function parseCSVLine(line) {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cur += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === ',') { out.push(cur.trim()); cur = ''; }
        else cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  // Main API Router
  async function dispatch(rawUrl, opts = {}) {
    const method = (opts.method || 'GET').toUpperCase();
    let body = opts.body;
    if (typeof body === 'string' && body.trim()) {
      try { body = JSON.parse(body); } catch { body = {}; }
    }
    body = body || {};

    // Normalize URL path & query string regardless of origin or file://
    let pathname = String(rawUrl || '');
    let queryStr = '';
    const qIdx = pathname.indexOf('?');
    if (qIdx >= 0) {
      queryStr = pathname.slice(qIdx + 1);
      pathname = pathname.slice(0, qIdx);
    }
    const apiIdx = pathname.indexOf('/api/');
    if (apiIdx >= 0) pathname = pathname.slice(apiIdx);
    else if (pathname.startsWith('api/')) pathname = '/' + pathname;
    if (pathname.length > 1 && pathname.endsWith('/')) pathname = pathname.slice(0, -1);

    const params = new URLSearchParams(queryStr);
    const db = getDB();

    const respond = (status, data) => ({ ok: status >= 200 && status < 300, status, data });

    // Public endpoints
    if (pathname === '/api/health' && method === 'GET') {
      return respond(200, { status: 'ok', app: 'NStock + POS (Frontend Prototype)', database: 'localStorage' });
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const ident = String(body.username || '').trim().toLowerCase();
      const pw = String(body.password || '');
      if (!ident || !pw) return respond(400, { error: 'Username/email and password are required.' });

      const user = db.users.find(
        u => u.username.toLowerCase() === ident || u.email.toLowerCase() === ident
      );
      if (!user || user.password !== pw) {
        return respond(401, { error: 'Invalid username or password.' });
      }
      if (user.status !== 'Active') {
        return respond(403, { error: 'This account is inactive. Contact an administrator.' });
      }
      if (body.portal === 'dashboard' && user.username.toLowerCase() === 'cashier') {
        return respond(403, { error: 'Cashier accounts cannot sign in to the NStock dashboard. Please use the POS Terminal.' });
      }

      const csrf = randomHex(24);
      setSession({ user_id: user.id, csrf_token: csrf });
      user.last_active = nowDateTimeSec();
      logActivity(db, user, 'Authentication', `${user.full_name} logged in`);
      commitDB(db);
      return respond(200, { user: getUserDict(db, user), csrf_token: csrf });
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      const user = getCurrentUser(db);
      if (user) {
        logActivity(db, user, 'Authentication', `${user.full_name} logged out`);
        commitDB(db);
      }
      setSession(null);
      return respond(200, { ok: true });
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const user = getCurrentUser(db);
      if (!user) return respond(401, { authenticated: false, user: null });
      let sess = getSession();
      if (!sess.csrf_token) {
        sess = { ...sess, csrf_token: randomHex(24) };
        setSession(sess);
      }
      return respond(200, { authenticated: true, user: getUserDict(db, user), csrf_token: sess.csrf_token });
    }

    // Require authentication for all remaining routes
    const user = getCurrentUser(db);
    if (!user) return respond(401, { error: 'Authentication required. Please log in.' });

    const userRole = db.roles.find(r => r.id === user.role_id)?.name || '';
    const requireRoles = (...allowed) => {
      if (!allowed.includes(userRole)) {
        return respond(403, { error: `Permission denied for role '${userRole}'.` });
      }
      return null;
    };

    // --- AUTH PROFILE / PASSWORD / PROTOTYPE ROLE SWITCHER ---
    if (pathname === '/api/auth/profile' && method === 'PUT') {
      const fullName = String(body.full_name || '').trim();
      const email = String(body.email || '').trim();
      if (fullName.length < 2 || !email.includes('@')) {
        return respond(400, { error: 'Valid full name and email are required.' });
      }
      const dup = db.users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.id !== user.id);
      if (dup) return respond(409, { error: 'Email is already in use.' });
      user.full_name = fullName;
      user.email = email;
      logActivity(db, user, 'Profile', `Updated profile for ${fullName}`);
      commitDB(db);
      return respond(200, { user: getUserDict(db, user) });
    }

    if (pathname === '/api/auth/password' && method === 'PUT') {
      const curPw = String(body.current_password || '');
      const newPw = String(body.new_password || '');
      if (user.password !== curPw) return respond(400, { error: 'Current password is incorrect.' });
      if (newPw.length < 6) return respond(400, { error: 'New password must be at least 6 characters.' });
      user.password = newPw;
      logActivity(db, user, 'Security', 'Changed account password');
      commitDB(db);
      return respond(200, { ok: true });
    }

    if (pathname === '/api/auth/switch-role' && method === 'POST') {
      const targetRoleName = String(body.role || '').trim();
      const roleObj = db.roles.find(r => r.name === targetRoleName);
      if (!roleObj) return respond(404, { error: 'Role not found.' });
      const targetUser = db.users.find(u => u.role_id === roleObj.id && u.status === 'Active');
      if (!targetUser) return respond(404, { error: `No active demo account for ${targetRoleName}.` });
      const csrf = getSession()?.csrf_token || randomHex(24);
      setSession({ user_id: targetUser.id, csrf_token: csrf });
      targetUser.last_active = nowDateTimeSec();
      logActivity(db, targetUser, 'Role Switcher', `Switched active prototype role to ${targetRoleName} (${targetUser.full_name})`);
      commitDB(db);
      return respond(200, { user: getUserDict(db, targetUser), csrf_token: csrf });
    }

    // --- PROTOTYPE RESET & CSV IMPORT ---
    if (pathname === '/api/prototype/reset' && method === 'POST') {
      const fresh = resetDB();
      const stillValid = fresh.users.find(u => u.id === user.id && u.status === 'Active') || fresh.users[0];
      setSession({ user_id: stillValid.id, csrf_token: getSession()?.csrf_token || randomHex(24) });
      logActivity(fresh, stillValid, 'System', 'Reset prototype data to initial synthetic bakery dataset');
      commitDB(fresh, true);
      return respond(200, { ok: true });
    }

    if (pathname === '/api/prototype/imports' && method === 'GET') {
      const rows = [...(db.data_imports || [])].sort((a, b) => b.id - a.id);
      return respond(200, rows);
    }

    if (pathname === '/api/prototype/imports' && method === 'POST') {
      const impType = String(body.type || 'Historical Sales').trim();
      const filename = String(body.filename || 'upload.csv').trim();
      const csvText = String(body.csv_text || '').trim();
      if (!csvText) return respond(400, { error: 'CSV file is empty.' });

      const lines = csvText.split(/\r?\n/).filter(l => l.trim().length > 0);
      if (lines.length < 2) return respond(400, { error: 'CSV must include a header row and at least one data row.' });

      const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase());
      const prodIdx = headers.findIndex(h => h.includes('product') || h.includes('item') || h.includes('name'));
      const qtyIdx = headers.findIndex(h => h.includes('qty') || h.includes('unit') || h.includes('quantity') || h.includes('sold'));
      const dateIdx = headers.findIndex(h => h.includes('date'));
      const totalIdx = headers.findIndex(h => h.includes('total') || h.includes('sales') || h.includes('amount') || h.includes('revenue'));

      let importedCount = 0;
      const fallbackProd = db.products.find(p => p.status === 'Active') || db.products[0];
      const baseDate = latestActiveDate(db) || todayISO();

      for (let i = 1; i < lines.length; i++) {
        const cols = parseCSVLine(lines[i]);
        if (!cols.length || cols.every(c => !c)) continue;

        let prod = fallbackProd;
        if (prodIdx >= 0 && cols[prodIdx]) {
          const pName = cols[prodIdx].toLowerCase();
          prod = db.products.find(p => p.name.toLowerCase() === pName || p.sku.toLowerCase() === pName) || fallbackProd;
        }
        const qty = Math.max(1, Math.round(Number(qtyIdx >= 0 ? cols[qtyIdx] : 1) || 1));
        const rawDate = (dateIdx >= 0 && /^\d{4}-\d{2}-\d{2}/.test(cols[dateIdx])) ? cols[dateIdx].slice(0, 10) : baseDate;
        const lineTotal = (totalIdx >= 0 && Number(cols[totalIdx]) > 0)
          ? round2(Number(cols[totalIdx]))
          : round2((prod ? prod.selling_price : 20) * qty);
        const unitPrice = round2(lineTotal / qty);

        const txId = nextId(db.sales_transactions);
        const code = `IMP-${rawDate.replace(/-/g, '')}-${String(txId).padStart(4, '0')}`;
        db.sales_transactions.push({
          id: txId,
          transaction_code: code,
          idempotency_key: null,
          pos_session_id: null,
          cashier_id: user.id,
          source: impType,
          subtotal: lineTotal,
          total_amount: lineTotal,
          payment_method: 'Cash',
          amount_received: lineTotal,
          change_amount: 0,
          status: 'Completed',
          inventory_deducted: false,
          void_reason: null,
          voided_by: null,
          transaction_date: `${rawDate} 12:00:00`
        });
        if (prod) {
          db.sales_items.push({
            id: nextId(db.sales_items),
            transaction_id: txId,
            product_id: prod.id,
            quantity: qty,
            unit_price: unitPrice,
            line_total: lineTotal
          });
        }
        importedCount++;
      }

      if (!importedCount) return respond(400, { error: 'No valid rows found in CSV file.' });

      if (!db.data_imports) db.data_imports = [];
      const rec = {
        id: nextId(db.data_imports),
        date: toDateTimeMin(nowDateTimeSec()),
        type: impType,
        filename,
        rows_imported: importedCount,
        status: 'Completed',
        by: user.full_name
      };
      db.data_imports.push(rec);
      logActivity(db, user, 'Data Import', `Imported ${importedCount} rows from ${filename} (${impType})`);
      commitDB(db, true);
      return respond(201, { ok: true, rows_imported: importedCount, record: rec });
    }

    // Fast lookup maps
    const invByIng = new Map(db.inventory.map(inv => [inv.ingredient_id, inv]));
    const ingById = new Map(db.ingredients.map(ing => [ing.id, ing]));
    const prodById = new Map(db.products.map(p => [p.id, p]));
    const catById = new Map(db.product_categories.map(c => [c.id, c]));
    const supById = new Map(db.suppliers.map(s => [s.id, s]));
    const userById = new Map(db.users.map(u => [u.id, u]));

    // --- DASHBOARD ---
    if (pathname === '/api/dashboard/summary' && method === 'GET') {
      const latestDate = latestActiveDate(db);
      let todaySales = 0, todayUnits = 0, todayTx = 0, prevSales = 0;

      if (latestDate) {
        const prevDate = addDaysISO(latestDate, -1);
        const todayTxIds = new Set();
        for (const tx of db.sales_transactions) {
          if (tx.status !== 'Completed') continue;
          const d = toDateStr(tx.transaction_date);
          if (d === latestDate) {
            todaySales += Number(tx.total_amount || 0);
            todayTx++;
            todayTxIds.add(tx.id);
          } else if (d === prevDate) {
            prevSales += Number(tx.total_amount || 0);
          }
        }
        for (const item of db.sales_items) {
          if (todayTxIds.has(item.transaction_id)) todayUnits += Number(item.quantity || 0);
        }
      }

      let lowCount = 0, normalCount = 0, highCount = 0;
      for (const ing of db.ingredients) {
        const inv = invByIng.get(ing.id);
        const qty = inv ? inv.current_qty : 0;
        const [cls] = stockStatus(qty, ing.min_stock_level, ing.max_stock_level);
        if (cls === 'low') lowCount++;
        else if (cls === 'high') highCount++;
        else normalCount++;
      }

      const pendingRecs = db.replenishment_recommendations.filter(r => r.status === 'Pending');
      const latestFc = [...db.forecasts].sort((a, b) => b.id - a.id)[0] || null;
      let fcItems = [];
      if (latestFc) {
        fcItems = db.forecast_details
          .filter(d => d.forecast_id === latestFc.id)
          .sort((a, b) => b.predicted_qty - a.predicted_qty)
          .slice(0, 8)
          .map(d => {
            const p = prodById.get(d.product_id);
            return {
              product: p ? p.name : '',
              qty: Math.round(d.predicted_qty),
              unit: p ? p.unit : 'pcs',
              confidence: d.confidence_label
            };
          });
      }

      const alerts = [...db.notifications].sort((a, b) => b.id - a.id).slice(0, 5).map(n => ({
        id: n.id,
        category: n.category,
        severity: n.severity,
        title: n.title,
        message: n.message,
        link: n.link,
        read: Boolean(n.is_read),
        date: toDateTimeMin(n.created_at)
      }));

      const logs = [...db.activity_logs].sort((a, b) => b.id - a.id).slice(0, 8).map(l => ({
        id: l.id,
        user: l.actor_name,
        category: l.category,
        action: l.action,
        timestamp: toDateTimeMin(l.created_at)
      }));

      return respond(200, {
        active_date: latestDate,
        kpis: {
          today_sales: round2(todaySales),
          prev_sales: round2(prevSales),
          today_units: Math.round(todayUnits),
          today_transactions: todayTx,
          total_ingredients: db.ingredients.length,
          low_stock_count: lowCount,
          normal_stock_count: normalCount,
          high_stock_count: highCount,
          pending_recommendations: pendingRecs.length
        },
        forecasts: fcItems,
        forecast_meta: {
          date: latestFc ? latestFc.forecast_date : null,
          method: latestFc ? latestFc.method : null,
          wape: latestFc ? latestFc.wape : null
        },
        recommendations: pendingRecs.slice(0, 5).map(r => {
          const ing = ingById.get(r.ingredient_id);
          return {
            id: r.id,
            ingredient: ing ? ing.name : '',
            recommended_qty: r.recommended_qty,
            unit: ing ? ing.unit : '',
            priority: r.priority
          };
        }),
        alerts,
        logs
      });
    }

    if (pathname === '/api/dashboard/sales-trends' && method === 'GET') {
      const latestDate = latestActiveDate(db);
      if (!latestDate) return respond(200, { days: [], best_selling: [], slow_moving: [] });

      const startD = addDaysISO(latestDate, -6);
      const byD = new Map();
      const validTxIds = new Set();

      for (const tx of db.sales_transactions) {
        if (tx.status !== 'Completed') continue;
        const d = toDateStr(tx.transaction_date);
        if (d >= startD && d <= latestDate) {
          const cur = byD.get(d) || { sales: 0, tx: 0 };
          cur.sales += Number(tx.total_amount || 0);
          cur.tx += 1;
          byD.set(d, cur);
        }
        if (d >= startD) validTxIds.add(tx.id);
      }

      const days = [];
      for (let k = 0; k < 7; k++) {
        const iso = addDaysISO(startD, k);
        const info = byD.get(iso) || { sales: 0, tx: 0 };
        days.push({ date: iso, label: formatShortMonthDay(iso), sales: round2(info.sales), tx: info.tx });
      }

      const prodQty = new Map();
      for (const item of db.sales_items) {
        if (validTxIds.has(item.transaction_id)) {
          prodQty.set(item.product_id, (prodQty.get(item.product_id) || 0) + Number(item.quantity || 0));
        }
      }
      const prodRows = [...prodQty.entries()]
        .map(([pid, qty]) => {
          const p = prodById.get(pid);
          return p ? { name: p.name, unit: p.unit, qty: Math.round(qty) } : null;
        })
        .filter(Boolean)
        .sort((a, b) => b.qty - a.qty);

      const best = prodRows.slice(0, 3);
      const slow = prodRows.length ? [...prodRows.slice(-3)].reverse() : [];
      return respond(200, { days, best_selling: best, slow_moving: slow });
    }

    if (pathname === '/api/dashboard/inventory-summary' && method === 'GET') {
      const shortages = [];
      const recent = [];
      for (const ing of db.ingredients) {
        const inv = invByIng.get(ing.id);
        const qty = inv ? inv.current_qty : 0;
        const [cls, label] = stockStatus(qty, ing.min_stock_level, ing.max_stock_level);
        const row = {
          id: ing.id,
          name: ing.name,
          qty: round2(qty),
          min: ing.min_stock_level,
          unit: ing.unit,
          status_cls: cls,
          status: label,
          updated: inv ? toDateTimeMin(inv.last_updated) : ''
        };
        if (cls === 'low') shortages.push(row);
        recent.push(row);
      }
      recent.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
      return respond(200, { shortages: shortages.slice(0, 5), recent_updates: recent.slice(0, 5) });
    }

    // --- CATALOG: CATEGORIES & PRODUCTS ---
    if (pathname === '/api/categories' && method === 'GET') {
      const cats = [...db.product_categories].sort((a, b) => a.name.localeCompare(b.name));
      return respond(200, cats.map(c => ({ id: c.id, name: c.name, description: c.description || '' })));
    }

    if (pathname === '/api/products' && method === 'GET') {
      const latest = latestActiveDate(db);
      const weeklyMap = new Map();
      const dailyMap = new Map();
      if (latest) {
        const weekStart = addDaysISO(latest, -6);
        const txDate = new Map();
        for (const tx of db.sales_transactions) {
          if (tx.status !== 'Completed') continue;
          const d = toDateStr(tx.transaction_date);
          if (d >= weekStart) txDate.set(tx.id, d);
        }
        for (const item of db.sales_items) {
          const d = txDate.get(item.transaction_id);
          if (!d) continue;
          weeklyMap.set(item.product_id, (weeklyMap.get(item.product_id) || 0) + Number(item.quantity || 0));
          if (d === latest) {
            dailyMap.set(item.product_id, (dailyMap.get(item.product_id) || 0) + Number(item.quantity || 0));
          }
        }
      }
      const prods = [...db.products].sort((a, b) => a.name.localeCompare(b.name));
      return respond(200, prods.map(p => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category_id: p.category_id,
        category: catById.get(p.category_id)?.name || '',
        selling_price: p.selling_price,
        unit: p.unit,
        status: p.status,
        daily_units: Math.round(dailyMap.get(p.id) || 0),
        weekly_units: Math.round(weeklyMap.get(p.id) || 0)
      })));
    }

    if (pathname === '/api/products' && method === 'POST') {
      const deny = requireRoles('Owner / Administrator', 'Branch Manager');
      if (deny) return deny;
      const name = String(body.name || '').trim();
      const price = Number(body.selling_price);
      const unit = String(body.unit || 'pcs').trim();
      const status = String(body.status || 'Active').trim();
      if (!name || Number.isNaN(price) || price <= 0) {
        return respond(400, { error: 'Valid product name and positive selling price are required.' });
      }
      if (db.products.some(p => p.name.toLowerCase() === name.toLowerCase())) {
        return respond(409, { error: 'A product with this name already exists.' });
      }
      let catId = body.category_id ? Number(body.category_id) : null;
      if (!catId) {
        const catName = String(body.category || 'Everyday Bread').trim();
        let cat = db.product_categories.find(c => c.name.toLowerCase() === catName.toLowerCase());
        if (!cat) {
          cat = { id: nextId(db.product_categories), name: catName, description: '' };
          db.product_categories.push(cat);
        }
        catId = cat.id;
      }
      const sku = String(body.sku || `YDB-${db.products.length + 101}`).trim();
      const p = {
        id: nextId(db.products),
        sku,
        name,
        category_id: catId,
        selling_price: price,
        unit,
        status,
        created_at: nowDateTimeSec()
      };
      db.products.push(p);
      logActivity(db, user, 'Products', `Added product ${name}`);
      commitDB(db, true);
      return respond(201, { id: p.id, name: p.name });
    }

    let match = pathname.match(/^\/api\/products\/(\d+)$/);
    if (match) {
      const deny = requireRoles('Owner / Administrator', 'Branch Manager');
      if (deny) return deny;
      const pid = Number(match[1]);
      const p = db.products.find(x => x.id === pid);
      if (!p) return respond(404, { error: 'Product not found' });

      if (method === 'PUT') {
        if ('name' in body) p.name = String(body.name).trim();
        if ('selling_price' in body) {
          const pr = Number(body.selling_price);
          if (Number.isNaN(pr) || pr <= 0) return respond(400, { error: 'Selling price must be positive.' });
          p.selling_price = pr;
        }
        if ('unit' in body) p.unit = String(body.unit).trim();
        if ('status' in body) p.status = String(body.status).trim();
        if (body.category_id) p.category_id = Number(body.category_id);
        else if ('category' in body) {
          const catName = String(body.category).trim();
          let cat = db.product_categories.find(c => c.name.toLowerCase() === catName.toLowerCase());
          if (!cat && catName) {
            cat = { id: nextId(db.product_categories), name: catName, description: '' };
            db.product_categories.push(cat);
          }
          if (cat) p.category_id = cat.id;
        }
        logActivity(db, user, 'Products', `Updated product ${p.name}`);
        commitDB(db, true);
        return respond(200, { ok: true });
      }

      if (method === 'DELETE') {
        if (db.sales_items.some(si => si.product_id === pid)) {
          p.status = 'Inactive';
          logActivity(db, user, 'Products', `Deactivated product ${p.name} (has sales history)`);
          commitDB(db, true);
          return respond(200, { ok: true, deactivated: true });
        }
        const removedRecipeIds = new Set(db.recipes.filter(r => r.product_id === pid).map(r => r.id));
        db.recipes = db.recipes.filter(r => r.product_id !== pid);
        db.recipe_ingredients = db.recipe_ingredients.filter(ri => !removedRecipeIds.has(ri.recipe_id));
        db.products = db.products.filter(x => x.id !== pid);
        logActivity(db, user, 'Products', `Deleted product ${p.name}`);
        commitDB(db, true);
        return respond(200, { ok: true });
      }
    }

    // --- CATALOG: INGREDIENTS ---
    if (pathname === '/api/ingredients' && method === 'GET') {
      const sorted = [...db.ingredients].sort((a, b) => a.name.localeCompare(b.name));
      return respond(200, sorted.map(ing => {
        const inv = invByIng.get(ing.id);
        return {
          id: ing.id,
          name: ing.name,
          unit: ing.unit,
          qty: round2(inv ? inv.current_qty : 0),
          min: ing.min_stock_level,
          max: ing.max_stock_level,
          supplier_id: ing.supplier_id,
          supplier: ing.supplier_id ? (supById.get(ing.supplier_id)?.name || '') : '',
          updated: inv ? toDateTimeMin(inv.last_updated) : ''
        };
      }));
    }

    if (pathname === '/api/ingredients' && method === 'POST') {
      const deny = requireRoles('Owner / Administrator', 'Branch Manager');
      if (deny) return deny;
      const name = String(body.name || '').trim();
      const unit = String(body.unit || '').trim();
      const qty = Number(body.qty ?? 0);
      const minLvl = Number(body.min ?? 10);
      const maxLvl = (body.max !== null && body.max !== undefined && body.max !== '') ? Number(body.max) : null;
      if (!name || !unit || qty < 0 || minLvl < 0) {
        return respond(400, { error: 'Valid ingredient name, unit, and non-negative quantities are required.' });
      }
      if (maxLvl !== null && maxLvl < minLvl) {
        return respond(400, { error: 'Max stock level must be >= min stock level.' });
      }
      if (db.ingredients.some(i => i.name.toLowerCase() === name.toLowerCase())) {
        return respond(409, { error: 'Ingredient already exists.' });
      }
      let supId = null;
      const supName = String(body.supplier || '').trim();
      if (supName) {
        let sup = db.suppliers.find(s => s.name.toLowerCase() === supName.toLowerCase());
        if (!sup) {
          sup = { id: nextId(db.suppliers), name: supName, contact_person: '', phone: '', email: '' };
          db.suppliers.push(sup);
        }
        supId = sup.id;
      }
      const ing = {
        id: nextId(db.ingredients),
        name,
        unit,
        min_stock_level: minLvl,
        max_stock_level: maxLvl,
        supplier_id: supId,
        created_at: nowDateTimeSec()
      };
      db.ingredients.push(ing);
      db.inventory.push({
        id: nextId(db.inventory),
        ingredient_id: ing.id,
        current_qty: qty,
        last_updated: nowDateTimeSec()
      });
      logActivity(db, user, 'Inventory', `Added ingredient ${name} (${qty} ${unit})`);
      commitDB(db, true);
      return respond(201, { id: ing.id });
    }

    match = pathname.match(/^\/api\/ingredients\/(\d+)$/);
    if (match) {
      const deny = requireRoles('Owner / Administrator', 'Branch Manager');
      if (deny) return deny;
      const iid = Number(match[1]);
      const ing = db.ingredients.find(x => x.id === iid);
      if (!ing) return respond(404, { error: 'Ingredient not found' });

      if (method === 'PUT') {
        if ('name' in body) ing.name = String(body.name).trim();
        if ('unit' in body) ing.unit = String(body.unit).trim();
        if ('min' in body) ing.min_stock_level = Number(body.min);
        if ('max' in body) {
          ing.max_stock_level = (body.max !== null && body.max !== undefined && body.max !== '') ? Number(body.max) : null;
        }
        const inv = invByIng.get(iid);
        if ('qty' in body && inv) {
          inv.current_qty = Math.max(0, Number(body.qty));
          inv.last_updated = nowDateTimeSec();
        }
        if ('supplier' in body) {
          const supName = String(body.supplier || '').trim();
          if (supName) {
            let sup = db.suppliers.find(s => s.name.toLowerCase() === supName.toLowerCase());
            if (!sup) {
              sup = { id: nextId(db.suppliers), name: supName, contact_person: '', phone: '', email: '' };
              db.suppliers.push(sup);
            }
            ing.supplier_id = sup.id;
          } else {
            ing.supplier_id = null;
          }
        }
        logActivity(db, user, 'Inventory', `Updated ingredient ${ing.name}`);
        commitDB(db, true);
        return respond(200, { ok: true });
      }

      if (method === 'DELETE') {
        db.ingredients = db.ingredients.filter(x => x.id !== iid);
        db.inventory = db.inventory.filter(x => x.ingredient_id !== iid);
        db.recipe_ingredients = db.recipe_ingredients.filter(x => x.ingredient_id !== iid);
        db.replenishment_recommendations = db.replenishment_recommendations.filter(x => x.ingredient_id !== iid);
        logActivity(db, user, 'Inventory', `Deleted ingredient ${ing.name}`);
        commitDB(db, true);
        return respond(200, { ok: true });
      }
    }

    // --- CATALOG: RECIPES ---
    if (pathname === '/api/recipes' && method === 'GET') {
      const sorted = [...db.recipes].sort((a, b) => a.name.localeCompare(b.name));
      return respond(200, sorted.map(r => {
        const prod = prodById.get(r.product_id);
        const rIngs = db.recipe_ingredients
          .filter(ri => ri.recipe_id === r.id)
          .map(ri => {
            const ing = ingById.get(ri.ingredient_id);
            return ing ? {
              id: ri.id,
              ingredient_id: ri.ingredient_id,
              name: ing.name,
              qty: ri.qty_required,
              unit: ing.unit
            } : null;
          })
          .filter(Boolean);
        return {
          id: r.id,
          product_id: r.product_id,
          product_name: prod ? prod.name : '',
          name: r.name,
          yield_qty: r.yield_qty,
          yield_unit: r.yield_unit,
          ingredients: rIngs
        };
      }));
    }

    if (pathname === '/api/recipes' && method === 'POST') {
      const deny = requireRoles('Owner / Administrator', 'Branch Manager');
      if (deny) return deny;
      const name = String(body.name || '').trim();
      const productId = Number(body.product_id || 0);
      const yieldQty = Number(body.yield_qty || 0);
      const yieldUnit = String(body.yield_unit || 'pcs').trim();
      if (!name || !productId || yieldQty <= 0) {
        return respond(400, { error: 'Valid recipe name, product, and positive yield are required.' });
      }
      const r = {
        id: nextId(db.recipes),
        product_id: productId,
        name,
        yield_qty: yieldQty,
        yield_unit: yieldUnit,
        created_at: nowDateTimeSec()
      };
      db.recipes.push(r);
      logActivity(db, user, 'Recipes', `Created recipe ${name}`);
      commitDB(db, true);
      return respond(201, { id: r.id });
    }

    match = pathname.match(/^\/api\/recipes\/(\d+)$/);
    if (match) {
      const deny = requireRoles('Owner / Administrator', 'Branch Manager');
      if (deny) return deny;
      const rid = Number(match[1]);
      const r = db.recipes.find(x => x.id === rid);
      if (!r) return respond(404, { error: 'Recipe not found' });

      if (method === 'PUT') {
        if ('name' in body) r.name = String(body.name).trim();
        if ('product_id' in body) r.product_id = Number(body.product_id);
        if ('yield_qty' in body) r.yield_qty = Number(body.yield_qty);
        if ('yield_unit' in body) r.yield_unit = String(body.yield_unit).trim();
        if (Array.isArray(body.ingredients)) {
          db.recipe_ingredients = db.recipe_ingredients.filter(ri => ri.recipe_id !== rid);
          for (const item of body.ingredients) {
            const ingId = Number(item.ingredient_id);
            const qty = Number(item.qty);
            if (ingId && qty > 0) {
              db.recipe_ingredients.push({
                id: nextId(db.recipe_ingredients),
                recipe_id: rid,
                ingredient_id: ingId,
                qty_required: qty
              });
            }
          }
        }
        logActivity(db, user, 'Recipes', `Updated recipe ${r.name}`);
        commitDB(db, true);
        return respond(200, { ok: true });
      }

      if (method === 'DELETE') {
        db.recipes = db.recipes.filter(x => x.id !== rid);
        db.recipe_ingredients = db.recipe_ingredients.filter(ri => ri.recipe_id !== rid);
        logActivity(db, user, 'Recipes', `Deleted recipe ${r.name}`);
        commitDB(db, true);
        return respond(200, { ok: true });
      }
    }

    // --- INVENTORY, MOVEMENTS, DELIVERIES, ADJUSTMENTS ---
    if (pathname === '/api/inventory' && method === 'GET') {
      const items = [...db.ingredients]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(ing => {
          const inv = invByIng.get(ing.id);
          const qty = inv ? inv.current_qty : 0;
          const [cls, label] = stockStatus(qty, ing.min_stock_level, ing.max_stock_level);
          return {
            id: ing.id,
            name: ing.name,
            qty: round2(qty),
            unit: ing.unit,
            min: ing.min_stock_level,
            max: ing.max_stock_level,
            status_cls: cls,
            status: label,
            supplier: ing.supplier_id ? (supById.get(ing.supplier_id)?.name || '') : '',
            updated: inv ? toDateTimeMin(inv.last_updated) : ''
          };
        });

      const movs = [...db.inventory_movements]
        .sort((a, b) => b.id - a.id)
        .slice(0, 150)
        .map(m => {
          const ing = ingById.get(m.ingredient_id);
          const actor = m.recorded_by_id ? userById.get(m.recorded_by_id) : null;
          return {
            id: m.id,
            date: toDateTimeMin(m.created_at),
            ingredient: ing ? ing.name : '',
            type: m.movement_type,
            qty: round2(m.quantity),
            unit: ing ? ing.unit : '',
            reason: m.reason,
            reference: m.reference_code || '',
            by: actor ? actor.full_name : 'System'
          };
        });

      const dels = [...db.deliveries]
        .sort((a, b) => String(b.delivery_date).localeCompare(String(a.delivery_date)) || (b.id - a.id))
        .slice(0, 100)
        .map(d => {
          const ing = ingById.get(d.ingredient_id);
          const sup = d.supplier_id ? supById.get(d.supplier_id) : null;
          return {
            id: d.id,
            code: d.delivery_code,
            date: toDateStr(d.delivery_date),
            ingredient_id: d.ingredient_id,
            ingredient: ing ? ing.name : '',
            qty: round2(d.quantity),
            unit: ing ? ing.unit : '',
            supplier: sup ? sup.name : '',
            status: d.status,
            notes: d.notes || ''
          };
        });

      const adjs = [...db.inventory_movements]
        .filter(m => m.movement_type === 'Adjustment')
        .sort((a, b) => b.id - a.id)
        .slice(0, 80)
        .map(a => {
          const ing = ingById.get(a.ingredient_id);
          const actor = a.recorded_by_id ? userById.get(a.recorded_by_id) : null;
          return {
            id: a.id,
            date: toDateTimeMin(a.created_at),
            ingredient: ing ? ing.name : '',
            prev_qty: a.prev_qty,
            new_qty: a.new_qty,
            qty: round2(a.quantity),
            unit: ing ? ing.unit : '',
            reason: a.reason,
            by: actor ? actor.full_name : 'System'
          };
        });

      return respond(200, { items, movements: movs, deliveries: dels, adjustments: adjs });
    }

    if (pathname === '/api/inventory/movements' && method === 'POST') {
      const ingId = Number(body.ingredient_id || 0);
      const mtype = String(body.type || '').trim();
      const qty = Number(body.qty || 0);
      const reason = String(body.reason || '').trim();
      if (!['Stock In', 'Stock Out'].includes(mtype) || qty <= 0 || !reason) {
        return respond(400, { error: 'Valid movement type, positive quantity, and reason are required.' });
      }
      const ing = ingById.get(ingId);
      const inv = invByIng.get(ingId);
      if (!ing || !inv) return respond(404, { error: 'Ingredient not found' });

      const prevQty = round2(inv.current_qty);
      const newQty = round2(mtype === 'Stock In' ? prevQty + qty : Math.max(0, prevQty - qty));
      inv.current_qty = newQty;
      inv.last_updated = nowDateTimeSec();

      db.inventory_movements.push({
        id: nextId(db.inventory_movements),
        ingredient_id: ing.id,
        movement_type: mtype,
        quantity: mtype === 'Stock In' ? qty : -qty,
        prev_qty: prevQty,
        new_qty: newQty,
        reason,
        reference_code: null,
        recorded_by_id: user.id,
        created_at: nowDateTimeSec()
      });

      const prefs = getUiPrefs();
      if (String(prefs.lowStockAlerts ?? 'true') !== 'false' && prevQty >= ing.min_stock_level && newQty < ing.min_stock_level) {
        db.notifications.push({
          id: nextId(db.notifications),
          category: 'Low-Stock Alerts',
          severity: 'critical',
          title: `Low Stock: ${ing.name}`,
          message: `${ing.name} dropped to ${newQty} ${ing.unit} (below minimum ${ing.min_stock_level} ${ing.unit}).`,
          link: 'inventory.html',
          is_read: false,
          created_at: nowDateTimeSec()
        });
      }

      logActivity(db, user, 'Inventory', `${mtype}: ${qty} ${ing.unit} ${ing.name}`);
      commitDB(db, true);
      return respond(201, { ok: true, new_qty: newQty });
    }

    if (pathname === '/api/inventory/deliveries' && method === 'POST') {
      const ingId = Number(body.ingredient_id || 0);
      const qty = Number(body.qty || 0);
      const supName = String(body.supplier || '').trim();
      const delDate = String(body.date || '').trim();
      const status = String(body.status || 'Scheduled').trim();
      const notes = String(body.notes || '').trim();
      if (qty <= 0 || !supName || !delDate || !['Scheduled', 'Received'].includes(status)) {
        return respond(400, { error: 'Valid ingredient, positive quantity, supplier, date, and status are required.' });
      }
      const ing = ingById.get(ingId);
      if (!ing) return respond(404, { error: 'Ingredient not found' });

      let sup = db.suppliers.find(s => s.name.toLowerCase() === supName.toLowerCase());
      if (!sup) {
        sup = { id: nextId(db.suppliers), name: supName, contact_person: '', phone: '', email: '' };
        db.suppliers.push(sup);
      }

      const code = `DL-${Math.floor(Date.now() / 1000)}`;
      const d = {
        id: nextId(db.deliveries),
        delivery_code: code,
        ingredient_id: ing.id,
        supplier_id: sup.id,
        quantity: qty,
        delivery_date: delDate,
        status,
        notes,
        received_by_id: status === 'Received' ? user.id : null,
        created_at: nowDateTimeSec()
      };
      db.deliveries.push(d);

      const inv = invByIng.get(ing.id);
      if (status === 'Received' && inv) {
        const prevQty = round2(inv.current_qty);
        const newQty = round2(prevQty + qty);
        inv.current_qty = newQty;
        inv.last_updated = nowDateTimeSec();
        db.inventory_movements.push({
          id: nextId(db.inventory_movements),
          ingredient_id: ing.id,
          movement_type: 'Stock In',
          quantity: qty,
          prev_qty: prevQty,
          new_qty: newQty,
          reason: `Delivery ${code} from ${sup.name}`,
          reference_code: code,
          recorded_by_id: user.id,
          created_at: nowDateTimeSec()
        });
      }

      logActivity(db, user, 'Deliveries', `Recorded ${status.toLowerCase()} delivery: ${qty} ${ing.unit} ${ing.name}`);
      commitDB(db, true);
      return respond(201, { id: d.id, code });
    }

    match = pathname.match(/^\/api\/inventory\/deliveries\/(\d+)\/receive$/);
    if (match && method === 'POST') {
      const did = Number(match[1]);
      const d = db.deliveries.find(x => x.id === did);
      if (!d) return respond(404, { error: 'Delivery not found' });
      if (d.status === 'Received') return respond(409, { error: 'Delivery already marked as received.' });

      d.status = 'Received';
      d.received_by_id = user.id;
      const ing = ingById.get(d.ingredient_id);
      const inv = invByIng.get(d.ingredient_id);
      if (ing && inv) {
        const prevQty = round2(inv.current_qty);
        const newQty = round2(prevQty + Number(d.quantity));
        inv.current_qty = newQty;
        inv.last_updated = nowDateTimeSec();
        db.inventory_movements.push({
          id: nextId(db.inventory_movements),
          ingredient_id: ing.id,
          movement_type: 'Stock In',
          quantity: Number(d.quantity),
          prev_qty: prevQty,
          new_qty: newQty,
          reason: `Delivery ${d.delivery_code} received`,
          reference_code: d.delivery_code,
          recorded_by_id: user.id,
          created_at: nowDateTimeSec()
        });
        logActivity(db, user, 'Deliveries', `Marked delivery ${d.delivery_code} received (+${d.quantity} ${ing.unit} ${ing.name})`);
      }
      commitDB(db, true);
      return respond(200, { ok: true });
    }

    if (pathname === '/api/inventory/adjustments' && method === 'POST') {
      const ingId = Number(body.ingredient_id || 0);
      const newQty = Number(body.new_qty ?? -1);
      const reason = String(body.reason || '').trim();
      if (Number.isNaN(newQty) || newQty < 0 || !reason) {
        return respond(400, { error: 'Valid non-negative physical count and reason are required.' });
      }
      const ing = ingById.get(ingId);
      const inv = invByIng.get(ingId);
      if (!ing || !inv) return respond(404, { error: 'Ingredient not found' });

      const prevQty = round2(inv.current_qty);
      const diff = round2(newQty - prevQty);
      inv.current_qty = round2(newQty);
      inv.last_updated = nowDateTimeSec();

      db.inventory_movements.push({
        id: nextId(db.inventory_movements),
        ingredient_id: ing.id,
        movement_type: 'Adjustment',
        quantity: diff,
        prev_qty: prevQty,
        new_qty: round2(newQty),
        reason,
        reference_code: null,
        recorded_by_id: user.id,
        created_at: nowDateTimeSec()
      });
      logActivity(db, user, 'Stock Adjustment', `Adjusted ${ing.name} from ${prevQty} to ${round2(newQty)} ${ing.unit} (${reason})`);
      commitDB(db, true);
      return respond(201, { ok: true, new_qty: round2(newQty) });
    }

    // --- SALES ---
    if (pathname === '/api/sales' && method === 'GET') {
      const limit = Math.min(Number(params.get('limit') || 100), 500);
      const countByTx = new Map();
      for (const si of db.sales_items) {
        countByTx.set(si.transaction_id, (countByTx.get(si.transaction_id) || 0) + 1);
      }
      const txs = [...db.sales_transactions]
        .sort((a, b) => String(b.transaction_date).localeCompare(String(a.transaction_date)) || (b.id - a.id))
        .slice(0, limit);
      return respond(200, txs.map(t => ({
        id: t.id,
        code: t.transaction_code,
        source: t.source,
        total_amount: round2(t.total_amount),
        payment_method: t.payment_method,
        status: t.status,
        cashier: t.cashier_id ? (userById.get(t.cashier_id)?.full_name || 'System') : 'System',
        date: toDateTimeMin(t.transaction_date),
        item_count: countByTx.get(t.id) || 0
      })));
    }

    if (pathname === '/api/sales/summary' && method === 'GET') {
      const latest = latestActiveDate(db);
      if (!latest) return respond(200, { days: [], prev_period_sales: 0, products: [], weekly: [], monthly: [] });

      const qFrom = params.get('from');
      const qTo = params.get('to');
      let dStart, dEnd, daysN;
      if (qFrom && qTo && /^\d{4}-\d{2}-\d{2}$/.test(qFrom) && /^\d{4}-\d{2}-\d{2}$/.test(qTo)) {
        dStart = qFrom <= qTo ? qFrom : qTo;
        dEnd = qFrom <= qTo ? qTo : qFrom;
        const [sy, sm, sd] = dStart.split('-').map(Number);
        const [ey, em, ed] = dEnd.split('-').map(Number);
        daysN = Math.max(1, Math.min(90, Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000) + 1));
      } else {
        daysN = Math.max(1, Number(params.get('days') || 7));
        dEnd = latest;
        dStart = addDaysISO(dEnd, -(daysN - 1));
      }
      const prevStart = addDaysISO(dStart, -daysN);
      const prevEnd = addDaysISO(dStart, -1);

      const byD = new Map();
      const curTxIds = new Set();
      const prevTxIds = new Set();
      let prevTotal = 0;
      const monthlyMap = new Map();
      const txDateById = new Map();

      for (const tx of db.sales_transactions) {
        if (tx.status !== 'Completed') continue;
        const d = toDateStr(tx.transaction_date);
        txDateById.set(tx.id, d);
        const ym = d.slice(0, 7);
        monthlyMap.set(ym, (monthlyMap.get(ym) || 0) + Number(tx.total_amount || 0));

        if (d >= dStart && d <= dEnd) {
          const info = byD.get(d) || { sales: 0, tx: 0 };
          info.sales += Number(tx.total_amount || 0);
          info.tx += 1;
          byD.set(d, info);
          curTxIds.add(tx.id);
        } else if (d >= prevStart && d <= prevEnd) {
          prevTotal += Number(tx.total_amount || 0);
          prevTxIds.add(tx.id);
        }
      }

      const unitsByD = new Map();
      const curProdAgg = new Map();
      const prevProdUnits = new Map();

      for (const si of db.sales_items) {
        if (curTxIds.has(si.transaction_id)) {
          const d = txDateById.get(si.transaction_id);
          unitsByD.set(d, (unitsByD.get(d) || 0) + Number(si.quantity || 0));
          const agg = curProdAgg.get(si.product_id) || { units: 0, sales: 0 };
          agg.units += Number(si.quantity || 0);
          agg.sales += Number(si.line_total || 0);
          curProdAgg.set(si.product_id, agg);
        } else if (prevTxIds.has(si.transaction_id)) {
          prevProdUnits.set(si.product_id, (prevProdUnits.get(si.product_id) || 0) + Number(si.quantity || 0));
        }
      }

      const daysList = [];
      for (let k = 0; k < daysN; k++) {
        const iso = addDaysISO(dStart, k);
        const info = byD.get(iso) || { sales: 0, tx: 0 };
        daysList.push({
          date: iso,
          label: formatShortMonthDay(iso),
          sales: round2(info.sales),
          tx: info.tx,
          units: Math.round(unitsByD.get(iso) || 0)
        });
      }

      const productsPerf = [...curProdAgg.entries()]
        .map(([pid, agg]) => {
          const p = prodById.get(pid);
          if (!p) return null;
          const prevU = prevProdUnits.get(pid) || 0;
          const curU = agg.units;
          const trend = curU > prevU * 1.05 ? 'inc' : (curU < prevU * 0.95 ? 'dec' : 'stable');
          return {
            id: p.id,
            name: p.name,
            category: catById.get(p.category_id)?.name || '',
            price: p.selling_price,
            unit: p.unit,
            units: Math.round(curU),
            sales: round2(agg.sales),
            trend
          };
        })
        .filter(Boolean)
        .sort((a, b) => b.sales - a.sales);

      // Last 4 weeks aggregation for the Weekly Sales Trend selector
      const weekly = [];
      for (let w = 3; w >= 0; w--) {
        const wEnd = addDaysISO(dEnd, -7 * w);
        const wStart = addDaysISO(wEnd, -6);
        let wSales = 0;
        for (const tx of db.sales_transactions) {
          if (tx.status !== 'Completed') continue;
          const d = toDateStr(tx.transaction_date);
          if (d >= wStart && d <= wEnd) wSales += Number(tx.total_amount || 0);
        }
        weekly.push({
          label: `${formatShortMonthDay(wStart)}–${formatShortMonthDay(wEnd)}`,
          sales: round2(wSales)
        });
      }

      const monthly = [...monthlyMap.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-6)
        .map(([label, sales]) => ({ label, sales: round2(sales) }));

      return respond(200, {
        from: dStart,
        to: dEnd,
        days: daysList,
        prev_period_sales: round2(prevTotal),
        products: productsPerf,
        weekly,
        monthly
      });
    }

    match = pathname.match(/^\/api\/sales\/(\d+)$/);
    if (match && method === 'GET') {
      const txId = Number(match[1]);
      const t = db.sales_transactions.find(x => x.id === txId);
      if (!t) return respond(404, { error: 'Transaction not found' });
      return respond(200, txDict(db, t, true, null, userById, prodById));
    }

    // --- FORECASTS & REPLENISHMENT ---
    if (pathname === '/api/forecasts' && method === 'GET') {
      const fc = [...db.forecasts].sort((a, b) => b.id - a.id)[0];
      if (!fc) return respond(200, { forecast: null, details: [] });
      const details = db.forecast_details
        .filter(d => d.forecast_id === fc.id)
        .sort((a, b) => b.predicted_qty - a.predicted_qty)
        .map(d => {
          const p = prodById.get(d.product_id);
          let factors = [];
          try { factors = JSON.parse(d.factors_json || '[]'); } catch {}
          return {
            product_id: d.product_id,
            name: p ? p.name : '',
            unit: p ? p.unit : 'pcs',
            recent_avg: d.recent_avg_qty,
            predicted_qty: Math.round(d.predicted_qty),
            diff: round1(d.predicted_qty - d.recent_avg_qty),
            confidence: d.confidence_label,
            explanation: d.explanation,
            factors
          };
        });
      return respond(200, {
        forecast: {
          id: fc.id,
          forecast_date: fc.forecast_date,
          horizon_days: fc.horizon_days,
          method: fc.method,
          mae: fc.mae,
          rmse: fc.rmse,
          wape: fc.wape,
          data_status: fc.data_status,
          created_at: toDateTimeMin(fc.created_at)
        },
        details
      });
    }

    if (pathname === '/api/forecasts/generate' && method === 'POST') {
      const horizon = Math.max(1, Math.min(Number(body.horizon_days || 1), 7));
      const fc = generateAndStoreForecast(db, horizon, user);
      logActivity(db, user, 'Forecasting', `Generated local statistical forecast for ${fc.forecast_date}`);
      commitDB(db, true);
      return respond(201, { ok: true, forecast_id: fc.id, forecast_date: fc.forecast_date });
    }

    if (pathname === '/api/forecasts/explanations' && method === 'GET') {
      const fc = [...db.forecasts].sort((a, b) => b.id - a.id)[0];
      if (!fc) return respond(200, []);
      const list = db.forecast_details
        .filter(d => d.forecast_id === fc.id)
        .sort((a, b) => b.predicted_qty - a.predicted_qty)
        .slice(0, 8)
        .map(d => {
          const p = prodById.get(d.product_id);
          let factors = [];
          try { factors = JSON.parse(d.factors_json || '[]'); } catch {}
          return {
            product: p ? p.name : '',
            predicted_qty: Math.round(d.predicted_qty),
            unit: p ? p.unit : 'pcs',
            confidence: d.confidence_label,
            explanation: d.explanation,
            factors
          };
        });
      return respond(200, list);
    }

    if (pathname === '/api/replenishment' && method === 'GET') {
      const recs = [...db.replenishment_recommendations].sort((a, b) => b.id - a.id);
      return respond(200, recs.map(r => {
        const ing = ingById.get(r.ingredient_id);
        const revUser = r.reviewed_by_id ? userById.get(r.reviewed_by_id) : null;
        let factors = [];
        try { factors = JSON.parse(r.factors_json || '[]'); } catch {}
        return {
          id: r.id,
          ingredient_id: r.ingredient_id,
          ingredient: ing ? ing.name : '',
          unit: ing ? ing.unit : '',
          current_stock: round2(r.current_stock),
          forecasted_consumption: round2(r.forecasted_consumption),
          recommended_qty: round2(r.recommended_qty),
          restock_date: r.restock_date,
          priority: r.priority,
          status: r.status,
          explanation: r.explanation,
          factors,
          reviewed_by: revUser ? revUser.full_name : '',
          reviewed_at: r.reviewed_at ? toDateTimeMin(r.reviewed_at) : '',
          remarks: r.remarks || ''
        };
      }));
    }

    match = pathname.match(/^\/api\/replenishment\/(\d+)\/review$/);
    if (match && method === 'POST') {
      const deny = requireRoles('Owner / Administrator', 'Branch Manager');
      if (deny) return deny;
      const rid = Number(match[1]);
      const rec = db.replenishment_recommendations.find(x => x.id === rid);
      if (!rec) return respond(404, { error: 'Recommendation not found' });
      const decision = String(body.status || '').trim();
      if (!['Approved', 'Modified', 'Rejected'].includes(decision)) {
        return respond(400, { error: 'Decision must be Approved, Modified, or Rejected.' });
      }
      if (decision === 'Modified') {
        const qty = Number(body.recommended_qty || 0);
        if (qty <= 0) return respond(400, { error: 'Modified quantity must be positive.' });
        rec.recommended_qty = qty;
      }
      rec.status = decision;
      rec.remarks = String(body.remarks || '').trim();
      rec.reviewed_by_id = user.id;
      rec.reviewed_at = nowDateTimeSec();
      const ing = ingById.get(rec.ingredient_id);
      logActivity(db, user, 'Replenishment', `${decision} ${ing ? ing.name : 'ingredient'} restock (${rec.recommended_qty} ${ing ? ing.unit : ''})`);
      commitDB(db, true);
      return respond(200, { ok: true });
    }

    // --- WASTE & LEFTOVERS ---
    if (pathname === '/api/waste' && method === 'GET') {
      const rows = [...db.waste_records]
        .sort((a, b) => String(b.recorded_date).localeCompare(String(a.recorded_date)) || (b.id - a.id))
        .slice(0, 250);
      const waste = [];
      const leftovers = [];
      for (const r of rows) {
        const prod = prodById.get(r.product_id);
        const actor = r.recorded_by_id ? userById.get(r.recorded_by_id) : null;
        const item = {
          id: r.id,
          product_id: r.product_id,
          product: prod ? prod.name : '',
          record_type: r.record_type,
          produced: r.produced_qty,
          sold: r.sold_qty,
          qty: r.quantity,
          reason: r.reason,
          remarks: r.remarks || '',
          date: toDateStr(r.recorded_date),
          by: actor ? actor.full_name : 'System'
        };
        if (r.record_type === 'Leftover') leftovers.push(item);
        else waste.push(item);
      }
      return respond(200, { waste, leftovers });
    }

    if (pathname === '/api/waste' && method === 'POST') {
      const pid = Number(body.product_id || 0);
      const qty = Number(body.qty || 0);
      const rdate = String(body.date || '').trim();
      const reason = String(body.reason || '').trim();
      const remarks = String(body.remarks || '').trim();
      if (!pid || qty <= 0 || !rdate || !reason) {
        return respond(400, { error: 'Product, positive quantity, date, and reason are required.' });
      }
      const prod = prodById.get(pid);
      if (!prod) return respond(404, { error: 'Product not found' });

      const w = {
        id: nextId(db.waste_records),
        product_id: pid,
        record_type: 'Waste',
        produced_qty: null,
        sold_qty: null,
        quantity: qty,
        reason,
        remarks,
        recorded_date: rdate,
        recorded_by_id: user.id,
        created_at: nowDateTimeSec()
      };
      db.waste_records.push(w);
      logActivity(db, user, 'Waste Monitoring', `Recorded waste: ${qty} ${prod.unit} ${prod.name} (${reason})`);
      commitDB(db, true);
      return respond(201, { id: w.id });
    }

    if (pathname === '/api/leftovers' && method === 'POST') {
      const pid = Number(body.product_id || 0);
      const produced = Number(body.produced || 0);
      const sold = Number(body.sold ?? -1);
      const rdate = String(body.date || '').trim();
      if (!pid || !rdate || produced <= 0 || sold < 0 || sold > produced) {
        return respond(400, { error: 'Valid product, date, and quantities (sold <= produced) are required.' });
      }
      const prod = prodById.get(pid);
      if (!prod) return respond(404, { error: 'Product not found' });
      const remaining = round2(produced - sold);

      const w = {
        id: nextId(db.waste_records),
        product_id: pid,
        record_type: 'Leftover',
        produced_qty: produced,
        sold_qty: sold,
        quantity: remaining,
        reason: 'End-of-day unsold count',
        remarks: String(body.remarks || '').trim(),
        recorded_date: rdate,
        recorded_by_id: user.id,
        created_at: nowDateTimeSec()
      };
      db.waste_records.push(w);
      logActivity(db, user, 'Waste Monitoring', `Recorded leftover for ${prod.name}: ${remaining} remaining`);
      commitDB(db, true);
      return respond(201, { id: w.id, remaining });
    }

    // --- REPORTS ---
    if (pathname.startsWith('/api/reports/')) {
      const defaultTo = latestActiveDate(db) || todayISO();
      const defaultFrom = addDaysISO(defaultTo, -6);
      const dFrom = params.get('from') || defaultFrom;
      const dTo = params.get('to') || defaultTo;

      if (pathname === '/api/reports/daily' && method === 'GET') {
        const txIds = new Set();
        for (const tx of db.sales_transactions) {
          if (tx.status === 'Completed' && toDateStr(tx.transaction_date) === dTo) txIds.add(tx.id);
        }
        const agg = new Map();
        for (const si of db.sales_items) {
          if (!txIds.has(si.transaction_id)) continue;
          const cur = agg.get(si.product_id) || { units: 0, sales: 0 };
          cur.units += Number(si.quantity || 0);
          cur.sales += Number(si.line_total || 0);
          agg.set(si.product_id, cur);
        }
        const rows = [...agg.entries()]
          .map(([pid, v]) => ({ name: prodById.get(pid)?.name || '', units: Math.round(v.units), sales: round2(v.sales) }))
          .sort((a, b) => b.sales - a.sales)
          .map((r, idx) => ({ rank: idx + 1, ...r }));

        const totalSales = rows.reduce((s, r) => s + r.sales, 0);
        const totalUnits = rows.reduce((s, r) => s + r.units, 0);

        const low = [];
        for (const ing of db.ingredients) {
          const inv = invByIng.get(ing.id);
          const qty = inv ? inv.current_qty : 0;
          if (stockStatus(qty, ing.min_stock_level, ing.max_stock_level)[0] === 'low') {
            low.push({ name: ing.name, qty: round2(qty), min: ing.min_stock_level, unit: ing.unit });
          }
        }

        let wQty = 0, lQty = 0;
        for (const w of db.waste_records) {
          if (toDateStr(w.recorded_date) !== dTo) continue;
          if (w.record_type === 'Waste') wQty += Number(w.quantity || 0);
          if (w.record_type === 'Leftover') lQty += Number(w.quantity || 0);
        }

        return respond(200, {
          date: dTo,
          total_sales: round2(totalSales),
          total_units: totalUnits,
          low_stock: low,
          waste_qty: Math.round(wQty),
          leftover_qty: Math.round(lQty),
          products: rows
        });
      }

      if (pathname === '/api/reports/sales' && method === 'GET') {
        const txIds = new Set();
        const byD = new Map();
        for (const tx of db.sales_transactions) {
          if (tx.status !== 'Completed') continue;
          const d = toDateStr(tx.transaction_date);
          if (d >= dFrom && d <= dTo) {
            txIds.add(tx.id);
            byD.set(d, (byD.get(d) || 0) + Number(tx.total_amount || 0));
          }
        }
        const agg = new Map();
        for (const si of db.sales_items) {
          if (!txIds.has(si.transaction_id)) continue;
          const cur = agg.get(si.product_id) || { units: 0, sales: 0 };
          cur.units += Number(si.quantity || 0);
          cur.sales += Number(si.line_total || 0);
          agg.set(si.product_id, cur);
        }
        const products = [...agg.entries()]
          .map(([pid, v]) => ({ name: prodById.get(pid)?.name || '', units: Math.round(v.units), sales: round2(v.sales) }))
          .sort((a, b) => b.sales - a.sales)
          .map((r, idx) => ({ rank: idx + 1, ...r }));

        const days = [...byD.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([d, sales]) => ({ date: d, label: formatShortMonthDay(d), sales: round2(sales) }));

        return respond(200, { from: dFrom, to: dTo, products, days });
      }

      if (pathname === '/api/reports/inventory' && method === 'GET') {
        const stocks = [...db.ingredients]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(i => {
            const inv = invByIng.get(i.id);
            const qty = inv ? inv.current_qty : 0;
            const [cls, label] = stockStatus(qty, i.min_stock_level, i.max_stock_level);
            return {
              name: i.name,
              qty: round2(qty),
              unit: i.unit,
              min: i.min_stock_level,
              max: i.max_stock_level,
              status: label,
              status_cls: cls
            };
          });

        const movements = [...db.inventory_movements]
          .sort((a, b) => b.id - a.id)
          .slice(0, 30)
          .map(m => {
            const ing = ingById.get(m.ingredient_id);
            return {
              date: toDateTimeMin(m.created_at),
              ingredient: ing ? ing.name : '',
              type: m.movement_type,
              qty: round2(m.quantity),
              unit: ing ? ing.unit : ''
            };
          });

        const replenishments = [...db.replenishment_recommendations]
          .sort((a, b) => b.id - a.id)
          .slice(0, 25)
          .map(r => {
            const ing = ingById.get(r.ingredient_id);
            return {
              ingredient: ing ? ing.name : '',
              recommended_qty: r.recommended_qty,
              unit: ing ? ing.unit : '',
              status: r.status
            };
          });

        return respond(200, { stocks, movements, replenishments });
      }

      if (pathname === '/api/reports/forecast' && method === 'GET') {
        const fc = [...db.forecasts].sort((a, b) => b.id - a.id)[0];
        if (!fc) return respond(200, { forecast: null, products: [], ingredients: [] });
        const products = db.forecast_details
          .filter(d => d.forecast_id === fc.id)
          .map(d => {
            const p = prodById.get(d.product_id);
            return {
              name: p ? p.name : '',
              unit: p ? p.unit : 'pcs',
              predicted: Math.round(d.predicted_qty),
              recent_avg: d.recent_avg_qty,
              confidence: d.confidence_label
            };
          });
        const ingredients = db.replenishment_recommendations
          .filter(r => r.forecast_id === fc.id)
          .map(r => {
            const ing = ingById.get(r.ingredient_id);
            return {
              ingredient: ing ? ing.name : '',
              current: r.current_stock,
              forecast_need: r.forecasted_consumption,
              recommended: r.recommended_qty,
              unit: ing ? ing.unit : ''
            };
          });
        return respond(200, {
          forecast: {
            date: fc.forecast_date,
            method: fc.method,
            mae: fc.mae,
            rmse: fc.rmse,
            wape: fc.wape,
            data_status: fc.data_status
          },
          products,
          ingredients
        });
      }

      if (pathname === '/api/reports/waste' && method === 'GET') {
        const rows = db.waste_records
          .filter(r => {
            const d = toDateStr(r.recorded_date);
            return d >= dFrom && d <= dTo;
          })
          .sort((a, b) => String(b.recorded_date).localeCompare(String(a.recorded_date)));
        const waste = rows
          .filter(r => r.record_type === 'Waste')
          .map(r => ({ date: toDateStr(r.recorded_date), product: prodById.get(r.product_id)?.name || '', qty: r.quantity, reason: r.reason }));
        const leftovers = rows
          .filter(r => r.record_type === 'Leftover')
          .map(r => ({ date: toDateStr(r.recorded_date), product: prodById.get(r.product_id)?.name || '', produced: r.produced_qty, sold: r.sold_qty, remaining: r.quantity }));
        return respond(200, { from: dFrom, to: dTo, waste, leftovers });
      }
    }

    // --- POS TERMINAL ---
    if (pathname === '/api/pos/products' && method === 'GET') {
      const prods = db.products
        .filter(p => p.status === 'Active')
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(p => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          category: catById.get(p.category_id)?.name || 'Other',
          price: p.selling_price,
          unit: p.unit
        }));
      return respond(200, prods);
    }

    if (pathname === '/api/pos/checkout' && method === 'POST') {
      if (!user.can_use_pos) {
        return respond(403, { error: 'Your account does not have POS cashier permission.' });
      }
      const items = body.items || [];
      const paymentMethod = String(body.payment_method || 'Cash').trim();
      const idemKey = String(body.idempotency_key || '').trim() || null;

      if (idemKey) {
        const existing = db.sales_transactions.find(t => t.idempotency_key === idemKey);
        if (existing) {
          return respond(200, { duplicate: true, transaction: txDict(db, existing, true, null, userById, prodById) });
        }
      }

      if (!Array.isArray(items) || !items.length) {
        return respond(400, { error: 'Cart cannot be empty.' });
      }
      if (!['Cash', 'E-wallet', 'Card'].includes(paymentMethod)) {
        return respond(400, { error: 'Invalid payment method.' });
      }

      let subtotal = 0;
      const lineItems = [];
      for (const entry of items) {
        const pid = Number(entry.product_id || 0);
        const qty = Number(entry.quantity || 0);
        if (qty <= 0) return respond(400, { error: 'Item quantity must be positive.' });
        const prod = prodById.get(pid);
        if (!prod || prod.status !== 'Active') {
          return respond(400, { error: `Product ID ${pid} is unavailable.` });
        }
        const lineTotal = round2(prod.selling_price * qty);
        subtotal += lineTotal;
        lineItems.push({ prod, qty, price: prod.selling_price, lineTotal });
      }

      subtotal = round2(subtotal);
      const totalAmount = subtotal;
      let amountReceived = totalAmount;
      let changeAmount = 0;

      if (paymentMethod === 'Cash') {
        amountReceived = Number(body.amount_received || 0);
        if (amountReceived < totalAmount) {
          return respond(400, { error: `Cash received (₱${amountReceived.toFixed(2)}) is less than total (₱${totalAmount.toFixed(2)}).` });
        }
        changeAmount = round2(amountReceived - totalAmount);
      }

      let sess = db.pos_sessions.find(s => s.cashier_id === user.id && s.status === 'Open');
      if (!sess) {
        sess = {
          id: nextId(db.pos_sessions),
          session_code: `POS-${todayISO().replace(/-/g, '')}-${user.id}`,
          cashier_id: user.id,
          opened_at: nowDateTimeSec(),
          closed_at: null,
          opening_cash: 2000,
          status: 'Open'
        };
        db.pos_sessions.push(sess);
      }

      const now = nowDateTimeSec();
      const stamp = now.replace(/[-:]/g, '').replace(' ', '-');
      const txCode = `POS-${stamp}-${randomHex(4).toUpperCase()}`;

      const tx = {
        id: nextId(db.sales_transactions),
        transaction_code: txCode,
        idempotency_key: idemKey,
        pos_session_id: sess.id,
        cashier_id: user.id,
        source: 'POS',
        subtotal,
        total_amount: totalAmount,
        payment_method: paymentMethod,
        amount_received: amountReceived,
        change_amount: changeAmount,
        status: 'Completed',
        inventory_deducted: false,
        void_reason: null,
        voided_by: null,
        transaction_date: now
      };
      db.sales_transactions.push(tx);

      const createdItems = [];
      let nextItemId = nextId(db.sales_items);
      for (const li of lineItems) {
        const si = {
          id: nextItemId++,
          transaction_id: tx.id,
          product_id: li.prod.id,
          quantity: li.qty,
          unit_price: li.price,
          line_total: li.lineTotal
        };
        db.sales_items.push(si);
        createdItems.push(si);
      }

      applyPosConsumption(db, tx, createdItems, user);
      logActivity(db, user, 'POS Sale', `Completed ${txCode} · ₱${totalAmount.toFixed(2)} (${paymentMethod})`);
      commitDB(db, true);

      const itemsMap = new Map([[tx.id, createdItems]]);
      return respond(201, { transaction: txDict(db, tx, true, itemsMap, userById, prodById) });
    }

    if (pathname === '/api/pos/transactions' && method === 'GET') {
      const txs = [...db.sales_transactions]
        .sort((a, b) => String(b.transaction_date).localeCompare(String(a.transaction_date)) || (b.id - a.id))
        .slice(0, 100);
      return respond(200, txs.map(t => txDict(db, t, false, null, userById, prodById)));
    }

    match = pathname.match(/^\/api\/pos\/transactions\/(\d+)$/);
    if (match && method === 'GET') {
      const txId = Number(match[1]);
      const t = db.sales_transactions.find(x => x.id === txId);
      if (!t) return respond(404, { error: 'Transaction not found' });
      return respond(200, txDict(db, t, true, null, userById, prodById));
    }

    match = pathname.match(/^\/api\/pos\/transactions\/(\d+)\/void$/);
    if (match && method === 'POST') {
      const deny = requireRoles('Owner / Administrator', 'Branch Manager');
      if (deny) return deny;
      const txId = Number(match[1]);
      const t = db.sales_transactions.find(x => x.id === txId);
      if (!t) return respond(404, { error: 'Transaction not found' });
      if (t.status === 'Voided') return respond(409, { error: 'Transaction is already voided.' });

      const reason = String(body.reason || '').trim() || 'Voided by manager';
      t.status = 'Voided';
      t.void_reason = reason;
      t.voided_by = user.id;
      reversePosConsumption(db, t, user);
      logActivity(db, user, 'POS Void', `Voided transaction ${t.transaction_code}: ${reason}`);
      commitDB(db, true);
      return respond(200, { ok: true, transaction: txDict(db, t, false, null, userById, prodById) });
    }

    // --- ADMIN, NOTIFICATIONS, USERS, ROLES, LOGS ---
    if (pathname === '/api/notifications' && method === 'GET') {
      const items = [...db.notifications]
        .sort((a, b) => b.id - a.id)
        .slice(0, 100)
        .map(n => ({
          id: n.id,
          category: n.category,
          severity: n.severity,
          title: n.title,
          message: n.message,
          link: n.link,
          read: Boolean(n.is_read),
          date: toDateTimeMin(n.created_at)
        }));
      return respond(200, items);
    }

    if (pathname === '/api/notifications/read-all' && method === 'PUT') {
      for (const n of db.notifications) n.is_read = true;
      commitDB(db, true);
      return respond(200, { ok: true });
    }

    match = pathname.match(/^\/api\/notifications\/(\d+)\/read$/);
    if (match && method === 'PUT') {
      const nid = Number(match[1]);
      const n = db.notifications.find(x => x.id === nid);
      if (!n) return respond(404, { error: 'Notification not found' });
      n.is_read = true;
      commitDB(db, true);
      return respond(200, { ok: true });
    }

    if (pathname === '/api/users' && method === 'GET') {
      const deny = requireRoles('Owner / Administrator', 'Branch Manager');
      if (deny) return deny;
      const list = [...db.users].sort((a, b) => a.id - b.id).map(u => ({
        id: u.id,
        username: u.username,
        full_name: u.full_name,
        email: u.email,
        role_id: u.role_id,
        role: db.roles.find(r => r.id === u.role_id)?.name || '',
        status: u.status,
        can_use_pos: Boolean(u.can_use_pos),
        last_active: u.last_active ? toDateTimeMin(u.last_active) : ''
      }));
      return respond(200, list);
    }

    if (pathname === '/api/users' && method === 'POST') {
      const deny = requireRoles('Owner / Administrator');
      if (deny) return deny;
      const username = String(body.username || '').trim();
      const fullName = String(body.full_name || '').trim();
      const email = String(body.email || '').trim();
      const password = String(body.password || 'demo123');
      const roleId = Number(body.role_id || 3);
      if (!username || !fullName || !email.includes('@') || password.length < 6) {
        return respond(400, { error: 'Valid username, full name, email, and 6+ char password are required.' });
      }
      if (db.users.some(u => u.username.toLowerCase() === username.toLowerCase() || u.email.toLowerCase() === email.toLowerCase())) {
        return respond(409, { error: 'Username or email already exists.' });
      }
      const u = {
        id: nextId(db.users),
        username,
        full_name: fullName,
        email,
        role_id: roleId,
        status: String(body.status || 'Active'),
        can_use_pos: body.can_use_pos !== undefined ? Boolean(body.can_use_pos) : true,
        last_active: nowDateTimeSec(),
        created_at: nowDateTimeSec(),
        password
      };
      db.users.push(u);
      logActivity(db, user, 'Users', `Created user ${fullName}`);
      commitDB(db, true);
      return respond(201, { id: u.id });
    }

    match = pathname.match(/^\/api\/users\/(\d+)$/);
    if (match && method === 'PUT') {
      const deny = requireRoles('Owner / Administrator');
      if (deny) return deny;
      const uid = Number(match[1]);
      const u = db.users.find(x => x.id === uid);
      if (!u) return respond(404, { error: 'User not found' });
      if ('full_name' in body) u.full_name = String(body.full_name).trim();
      if ('email' in body) u.email = String(body.email).trim();
      if ('role_id' in body) u.role_id = Number(body.role_id);
      if ('status' in body) u.status = String(body.status).trim();
      if ('can_use_pos' in body) u.can_use_pos = Boolean(body.can_use_pos);
      logActivity(db, user, 'Users', `Updated user ${u.full_name} (${u.status})`);
      commitDB(db, true);
      return respond(200, { ok: true });
    }

    if (pathname === '/api/roles' && method === 'GET') {
      const roles = [...db.roles].sort((a, b) => a.id - b.id).map(r => ({
        id: r.id,
        name: r.name,
        description: r.description || ''
      }));
      return respond(200, roles);
    }

    if (pathname === '/api/logs' && method === 'GET') {
      const deny = requireRoles('Owner / Administrator', 'Branch Manager');
      if (deny) return deny;
      const logs = [...db.activity_logs]
        .sort((a, b) => b.id - a.id)
        .slice(0, 100)
        .map(l => ({
          id: l.id,
          timestamp: toDateTimeMin(l.created_at),
          user: l.actor_name,
          category: l.category,
          action: l.action
        }));
      return respond(200, logs);
    }

    return respond(404, { error: `Unknown prototype endpoint: ${method} ${pathname}` });
  }

  window.NSTOCK_DISPATCH = dispatch;

  // Intercept window.fetch for any /api/* requests as a universal fallback
  const nativeFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = async function (input, init = {}) {
    const url = typeof input === 'string' ? input : (input && input.url ? input.url : String(input));
    if (url.includes('/api/') || url.startsWith('api/')) {
      const res = await dispatch(url, init);
      return new Response(JSON.stringify(res.data), {
        status: res.status,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (nativeFetch) return nativeFetch(input, init);
    throw new Error('Network fetch unavailable');
  };
})();
