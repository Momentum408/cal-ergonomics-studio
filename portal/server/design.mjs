// Routes for the approved designer's workspace and for the rep who answers sample and file requests.
import {HttpError} from './backend.mjs';
import {fileName, scheduleCsv} from './files.mjs';
import * as v from './design-views.mjs';

export function designRoutes({api, cat, go, text, uuidOf, companyOf, needStaff, one, UUID, origin, seen}) {
  const C = `/portal/c/(${UUID})`, retry = e => [400, 409, 422].includes(e.status);
  const studio = (ctx, id) => { const c = companyOf(ctx, id); if (c.kind !== 'design') throw new HttpError(404, 'Not found, or you do not have access.'); return c; };
  const REQ = 'design_requests?select=*,design_request_items(*),design_request_events(*)', reqOrder = '&design_request_items.order=line_no&design_request_events.order=created_at';
  const day = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : null;
  const get = {
    specs: (ctx, c) => api.get(ctx.token, `saved_specs?company_id=eq.${c}&archived_at=is.null&order=product_id,created_at`),
    projects: (ctx, c) => api.get(ctx.token, `projects?company_id=eq.${c}&select=id,name,project_items(id,product_id,space,zone,qty,note,spec,cfg)&order=updated_at.desc&project_items.order=line_no`),
    boards: (ctx, c) => api.get(ctx.token, `spec_boards?company_id=eq.${c}&archived_at=is.null&select=*,spec_rooms(id,name,position),spec_lines(id,product_id,spec,cfg)&order=updated_at.desc&spec_rooms.order=position`),
    async board(ctx, c, id) {
      const b = one(await api.get(ctx.token, `spec_boards?id=eq.${id}&company_id=eq.${c}&archived_at=is.null&select=*,spec_rooms(*,spec_lines(*))&spec_rooms.order=position&spec_rooms.spec_lines.order=position`));
      return {...b, rooms: b.spec_rooms.map(r => ({id: r.id, name: r.name, lines: r.spec_lines}))};
    },
    brand: async (ctx, c) => (await api.get(ctx.token, `company_brands?company_id=eq.${c}`))[0],
  };
  const known = id => { if (!cat.has(id)) throw new HttpError(422, 'That product is no longer in the catalogue. Choose another.'); return id; };
  // "spec:<uuid>" from the library, or "product:<id>" from the catalogue
  const pick = (value, specs) => {
    const [kind, id] = String(value || '').split(/:(.*)/s);
    if (kind === 'product') return {product: known(id), cfg: null, label: ''};
    const s = kind === 'spec' && specs.find(x => x.id === id);
    if (!s) throw new HttpError(422, 'Choose a product.');
    return {product: s.product_id, cfg: s.cfg, label: s.label};
  };
  const absolute = cfg => cfg?.link ? {...cfg, link: origin + cfg.link} : cfg;
  const line = l => ({id: l.product_id, cfg: absolute(l.cfg), qty: +l.qty, ref: l.ref || '', choice: l.choice || 'selected', note: l.note || '', memo: l.memo || ''});

  const boardsPage = async (ctx, id, error) => { const company = studio(ctx, id), [boards, projects] = await Promise.all([get.boards(ctx, id), get.projects(ctx, id)]); return {title: 'Spec boards', body: v.boards({company, boards, projects, cat, error})}; };
  const boardPage = async (ctx, id, bid, {error, saved, typed} = {}) => { const company = studio(ctx, id), [b, specs] = await Promise.all([get.board(ctx, id, bid), get.specs(ctx, id)]); return {title: b.name, body: v.board({company, b: typed ? {...typed, version: b.version, updated_at: b.updated_at} : b, specs, cat, error, saved})}; };
  const libraryPage = async (ctx, id, {error, saved} = {}) => { const company = studio(ctx, id), [specs, projects, boards] = await Promise.all([get.specs(ctx, id), get.projects(ctx, id), get.boards(ctx, id)]); return {title: 'Library', body: v.library({company, specs, projects, boards, cat, error, saved})}; };
  const saveBoard = (ctx, company, board, project, doc, version, key) => api.rpc(ctx.token, 'save_spec_board', {p_company: company, p_board: board, p_project: project, p_doc: doc, p_expected_version: version, p_key: key}).then(r => r[0]);

  // Every button on the board saves what was typed, then does its one thing.
  function edit(b, form) {
    const int = s => { const n = Number(s); if (!Number.isInteger(n) || n < 1 || n > 99999) throw new HttpError(422, 'Quantities must be whole numbers from 1 to 99,999.'); return n; };
    const rooms = b.rooms.map(r => ({id: r.id, name: text(form, 'room_' + r.id, 121) || r.name, lines: []})), byId = new Map(rooms.map(r => [r.id, r]));
    const bad = [];
    for (const r of b.rooms) for (const l of r.lines) {
      const n = {...l, ref: text(form, 'ref_' + l.id, 31), choice: form['choice_' + l.id] === 'alternate' ? 'alternate' : 'selected', note: text(form, 'note_' + l.id, 2001), memo: text(form, 'memo_' + l.id, 2001), qty: form['qty_' + l.id]};
      try { int(n.qty); } catch (e) { bad.push(e); }
      (byId.get(form['in_' + l.id]) || byId.get(r.id)).lines.push(n);
    }
    return {b: {...b, name: text(form, 'name', 121), client_name: text(form, 'client', 161), intro: text(form, 'intro', 3001), rooms}, bad: bad[0], int};
  }
  async function change(ctx, m, form) {
    const cid = m[1], bid = m[2]; studio(ctx, cid);
    const before = await get.board(ctx, cid, bid), {b, bad, int} = edit(before, form), [what, target] = String(form.do || 'save').split(':');
    const find = () => { for (const r of b.rooms) { const i = r.lines.findIndex(l => l.id === target); if (i >= 0) return [r, i, r.lines[i]]; } throw new HttpError(409, 'A colleague changed this board since you opened it. Your changes were not saved. Review the latest version, then make them again.'); };
    let at = '', saved = '1';
    try {
      if (+form.version !== before.version) throw new HttpError(409, 'A colleague changed this board since you opened it. Your changes were not saved. Review the latest version, then make them again.');
      if (bad) throw bad;
      if (what === 'add') { const p = pick(form.add, await get.specs(ctx, cid)), r = b.rooms.find(x => x.id === form.add_in) || b.rooms[0]; r.lines.push({product_id: p.product, cfg: p.cfg, qty: int(form.add_qty || 1)}); at = b.rooms.indexOf(r); }
      else if (what === 'add-room') { const name = text(form, 'new_room', 121); if (!name) throw new HttpError(422, 'Name the new room.'); b.rooms.push({name, lines: []}); at = b.rooms.length - 1; }
      else if (what === 'drop-room') { const i = b.rooms.findIndex(r => r.id === target); if (i >= 0 && !b.rooms[i].lines.length && b.rooms.length > 1) b.rooms.splice(i, 1); }
      else if (['up', 'copy', 'drop'].includes(what)) { const [r, i, l] = find(); at = b.rooms.indexOf(r); if (what === 'drop') r.lines.splice(i, 1); else if (what === 'copy') r.lines.splice(i + 1, 0, {...l}); else if (i) r.lines.splice(i - 1, 2, l, r.lines[i - 1]); }
      else if (what === 'model') { const [r, , l] = find(), s = (await get.specs(ctx, cid)).find(x => x.id === form['model_' + l.id] && x.product_id === l.product_id); if (!s) throw new HttpError(422, 'Choose a configuration of this product from your library.'); Object.assign(l, {cfg: s.cfg, spec: s.spec}); at = b.rooms.indexOf(r); }
      else if (what === 'keep') { const [, , l] = find(); await api.rpc(ctx.token, 'save_specs', {p_company: cid, p_items: [line(l)]}); saved = 'library'; }
      await saveBoard(ctx, cid, bid, null, {name: b.name, client: b.client_name, intro: b.intro, rooms: b.rooms.map(r => ({name: r.name, lines: r.lines.map(line)}))}, before.version, null);
    } catch (e) {
      if (!retry(e)) throw e;
      // a conflict shows the colleague's version; anything else keeps what was typed so it can be corrected
      return {...await boardPage(ctx, cid, bid, {error: e.message, typed: e.status === 409 ? null : b}), status: e.status};
    }
    return go(`/portal/c/${cid}/boards/${bid}?saved=${saved}${at === '' ? '' : '#room-' + (await get.board(ctx, cid, bid)).rooms[at]?.id}`);
  }

  // ---------- comparisons ----------
  const picksOf = q => Object.fromEntries(['a', 'b', 'c', 'd'].map(k => [k, String((q.get ? q.get(k) : q[k]) || '').slice(0, 100)]));
  async function comparePage(ctx, id, picks, error) {
    const company = studio(ctx, id), [specs, saved] = await Promise.all([get.specs(ctx, id), api.get(ctx.token, `comparisons?company_id=eq.${id}&order=created_at.desc`)]);
    const entries = Object.values(picks).filter(Boolean).flatMap(p => { try { return [pick(p, specs)]; } catch { return []; } });
    return {title: 'Compare', body: v.compare({company, cat, specs, picks, entries, saved, error})};
  }
  // ---------- samples and files ----------
  const reqOf = async (ctx, id, extra = '') => one(await api.get(ctx.token, `${REQ}${extra}&id=eq.${id}${reqOrder}`));
  const live = r => !['declined', 'cancelled'].includes(r.status);
  async function samplesPage(ctx, id, bid, more = {}) {
    const company = studio(ctx, id), [boards, specs] = await Promise.all([get.boards(ctx, id), get.specs(ctx, id)]), b = boards.find(x => x.id === bid);
    // one row per configuration, however many rooms use it
    const lines = b ? [...new Map(b.spec_lines.map(l => [l.product_id + '|' + (l.spec || ''), l])).values()] : specs;
    return {title: 'Request samples', body: v.newSamples({company, boards, scope: b?.id, lines, cat, ...more}), lines};
  }
  async function productPage(ctx, id, pid, error) {
    const company = studio(ctx, id); if (!cat.has(pid)) throw new HttpError(404, 'Not found, or you do not have access.');
    const [rows, boards] = await Promise.all([api.get(ctx.token, `${REQ}&company_id=eq.${id}&kind=eq.file&order=created_at.desc`), get.boards(ctx, id)]);
    return {title: cat.product(pid).name, body: v.productFiles({company, id: pid, cat, boards, error, requests: rows.filter(r => r.design_request_items.some(i => i.product_id === pid))})};
  }
  const requestPage = async (ctx, cid, id, error) => { const company = studio(ctx, cid), r = await reqOf(ctx, id, `&company_id=eq.${cid}`); return {title: `Request ${r.number}`, body: v.designRequest({company, r, cat, error, act: `/portal/c/${cid}/requests/${id}`, back: `/portal/c/${cid}/requests`})}; };
  const staffPage = async (ctx, id, error) => { needStaff(ctx, 'rep'); const r = await reqOf(ctx, id, ',design_request_work!inner(assigned_to)'); return {title: `Request ${r.number}`, body: v.designRequest({r, cat, error, staff: true, act: `/portal/team/samples/${id}`, back: '/portal/team/samples'})}; };
  const answer = async (ctx, id, form, page, to) => {
    try { await api.rpc(ctx.token, 'answer_design_request', {p_request: id, p_status: text(form, 'status', 20) || null, p_body: text(form, 'body', 4000), p_expected_version: +form.version || 0}); return go(to); }
    catch (e) { if (!retry(e)) throw e; return {...await page(e.message), status: e.status}; }
  };

  return [
    [`GET ${C}/boards`, ({ctx, m}) => boardsPage(ctx, m[1])],
    [`POST ${C}/boards`, async ({ctx, m, form}) => {
      studio(ctx, m[1]);
      try {
        let rooms = [{name: 'General', lines: []}], project = null;
        if (form.project) {
          project = (await get.projects(ctx, m[1])).find(p => p.id === form.project); if (!project) throw new HttpError(404, 'Not found, or you do not have access.');
          const by = Map.groupBy(project.project_items, i => [cat.space(i.space), i.zone].filter(Boolean).join(' · ').slice(0, 120) || 'General');
          rooms = [...by].map(([name, items]) => ({name, lines: items.map(line)}));
        }
        const r = await saveBoard(ctx, m[1], null, project?.id || null, {name: text(form, 'name', 121), client: text(form, 'client', 161), intro: '', rooms}, null, uuidOf(form.key));
        return go(`/portal/c/${m[1]}/boards/${r.board_id}`);
      } catch (e) { if (!retry(e)) throw e; return {...await boardsPage(ctx, m[1], e.message), status: e.status}; }
    }],
    [`GET ${C}/boards/(${UUID})`, ({ctx, m, url}) => boardPage(ctx, m[1], m[2], {saved: url.searchParams.get('saved')})],
    [`POST ${C}/boards/(${UUID})`, ({ctx, m, form}) => change(ctx, m, form)],
    [`POST ${C}/boards/(${UUID})/remove`, async ({ctx, m}) => { studio(ctx, m[1]); await get.board(ctx, m[1], m[2]); await api.rpc(ctx.token, 'archive_spec_board', {p_board: m[2]}); return go(`/portal/c/${m[1]}/boards`); }],
    // a project from the board, so nothing is typed twice: only what is selected, with its room and reference
    [`POST ${C}/boards/(${UUID})/project`, async ({ctx, m, form}) => {
      studio(ctx, m[1]); const b = await get.board(ctx, m[1], m[2]);
      try {
        const items = b.rooms.flatMap(r => r.lines.filter(l => l.choice === 'selected').map(l => ({id: l.product_id, qty: +l.qty, space: '', zone: r.name, note: [l.ref && `Reference ${l.ref}`, l.note].filter(Boolean).join('. ').slice(0, 2000), cfg: absolute(l.cfg)})));
        const r = await api.rpc(ctx.token, 'save_board', {p_company: m[1], p_project: null, p_name: b.name, p_items: items, p_expected_version: null, p_save_key: uuidOf(form.key)});
        return go(`/portal/c/${m[1]}/p/${(Array.isArray(r) ? r[0] : r).project_id}`);
      } catch (e) { if (!retry(e)) throw e; return {...await boardPage(ctx, m[1], m[2], {error: e.message}), status: e.status}; }
    }],
    [`GET ${C}/boards/(${UUID})/present`, async ({ctx, m, url}) => { const company = studio(ctx, m[1]), [b, brand] = await Promise.all([get.board(ctx, m[1], m[2]), get.brand(ctx, m[1])]); return {title: b.name, from: brand?.display_name || company.name, wide: true, body: v.present({company, b, brand, cat, alternates: url.searchParams.get('alternates') !== 'no'})}; }],

    [`GET ${C}/boards/(${UUID})/schedule\\.csv`, async ({ctx, m}) => { studio(ctx, m[1]); const b = await get.board(ctx, m[1], m[2]); return {file: scheduleCsv({b, cat, origin}), name: fileName('schedule', b.name, 'v' + b.version) + '.csv', type: 'text/csv; charset=utf-8'}; }],
    [`GET ${C}/library`, ({ctx, m, url}) => libraryPage(ctx, m[1], {saved: {added: 'Added to your library.', saved: 'Saved.', removed: 'Removed from your library. Boards that use it keep their copy.'}[url.searchParams.get('done')]})],
    [`POST ${C}/library`, async ({ctx, m, form}) => {
      studio(ctx, m[1]);
      try {
        const items = (await get.projects(ctx, m[1])).flatMap(p => p.project_items).filter(i => form['item_' + i.id]);
        await api.rpc(ctx.token, 'save_specs', {p_company: m[1], p_items: items.map(line)}); return go(`/portal/c/${m[1]}/library?done=added`);
      } catch (e) { if (!retry(e)) throw e; return {...await libraryPage(ctx, m[1], {error: e.message}), status: e.status}; }
    }],
    [`POST ${C}/library/(${UUID})`, async ({ctx, m, form}) => {
      studio(ctx, m[1]);
      try { await api.rpc(ctx.token, 'update_spec', {p_spec: m[2], p_label: text(form, 'label', 161), p_note: text(form, 'note', 2000), p_archive: form.do === 'remove'}); return go(`/portal/c/${m[1]}/library?done=${form.do === 'remove' ? 'removed' : 'saved'}`); }
      catch (e) { if (!retry(e)) throw e; return {...await libraryPage(ctx, m[1], {error: e.message}), status: e.status}; }
    }],
    [`POST ${C}/library/(${UUID})/board`, async ({ctx, m, form}) => {
      studio(ctx, m[1]);
      try {
        const [bid, rid] = String(form.room || '').split(':'), s = one((await get.specs(ctx, m[1])).filter(x => x.id === m[2])), b = await get.board(ctx, m[1], uuidOf(bid)), r = one(b.rooms.filter(x => x.id === rid)), qty = Number(form.qty);
        if (!Number.isInteger(qty) || qty < 1 || qty > 99999) throw new HttpError(422, 'Quantities must be whole numbers from 1 to 99,999.');
        r.lines.push({product_id: s.product_id, cfg: s.cfg, qty});
        await saveBoard(ctx, m[1], bid, null, {name: b.name, client: b.client_name, intro: b.intro, rooms: b.rooms.map(x => ({name: x.name, lines: x.lines.map(line)}))}, b.version, null);
        return go(`/portal/c/${m[1]}/boards/${bid}?saved=1#room-${(await get.board(ctx, m[1], bid)).rooms[b.rooms.indexOf(r)]?.id}`);
      } catch (e) { if (!retry(e)) throw e; return {...await libraryPage(ctx, m[1], {error: e.message}), status: e.status}; }
    }],
    // A configuration left on a product page: checked against the published models and options before it is kept.
    [`POST /portal/api/specs`, async ({ctx, form}) => {
      const cid = uuidOf(form.company), id = String(form.product || ''); studio(ctx, cid);
      const model = cat.has(id) && cat.details(id).models.find(x => x.code === form.model); if (!model) throw new HttpError(422, 'That model is no longer published. Configure it again.');
      const chosen = Object.entries(form.opts && typeof form.opts === 'object' ? form.opts : {}).slice(0, 60).map(([k, x]) => [String(k), String(x)]);
      const offered = new Set(model.options.flatMap(g => g.options.map(o => o.code || o.label)));
      if (chosen.some(([k, x]) => k !== 'Fabric' && !offered.has(x))) throw new HttpError(422, 'One of the chosen options is no longer published. Configure it again.');
      const query = new URLSearchParams({m: model.code}), o = chosen.map(([k, x]) => encodeURIComponent(k) + ':' + encodeURIComponent(x)).join('|'); if (o) query.set('o', o);
      await api.rpc(ctx.token, 'save_specs', {p_company: cid, p_items: [{id, cfg: {spec: [model.code, ...chosen.map(([, x]) => x)].join(' · '), title: `${cat.product(id).name} ${model.code}`, opts: [['Model', model.code], ...chosen], link: `${origin}/products/${id}/index.html?${query}#builder`}}]});
      return {json: {ok: true}};
    }],

    [`GET ${C}/compare`, ({ctx, m, url}) => comparePage(ctx, m[1], picksOf(url.searchParams))],
    [`POST ${C}/compare`, async ({ctx, m, form}) => {
      studio(ctx, m[1]); const picks = picksOf(form);
      try { const specs = await get.specs(ctx, m[1]), entries = Object.values(picks).filter(Boolean).map(p => pick(p, specs)); const id = await api.rpc(ctx.token, 'save_comparison', {p_company: m[1], p_name: text(form, 'name', 121), p_note: text(form, 'note', 2000), p_entries: entries.map(e => ({id: e.product, label: e.label, cfg: absolute(e.cfg)}))}); return go(`/portal/c/${m[1]}/compare/${id}`); }
      catch (e) { if (!retry(e)) throw e; return {...await comparePage(ctx, m[1], picks, e.message), status: e.status}; }
    }],
    [`GET ${C}/compare/(${UUID})`, async ({ctx, m}) => { const company = studio(ctx, m[1]), c = one(await api.get(ctx.token, `comparisons?id=eq.${m[2]}&company_id=eq.${m[1]}`)); return {title: c.name, body: v.compare({company, cat, specs: await get.specs(ctx, m[1]), picks: {}, entries: c.entries, saved: [], comparison: c})}; }],
    [`POST ${C}/compare/(${UUID})/remove`, async ({ctx, m}) => { studio(ctx, m[1]); one(await api.get(ctx.token, `comparisons?id=eq.${m[2]}&company_id=eq.${m[1]}&select=id`)); await api.rpc(ctx.token, 'delete_comparison', {p_comparison: m[2]}); return go(`/portal/c/${m[1]}/compare`); }],

    [`GET ${C}/files`, async ({ctx, m, url}) => {
      const company = studio(ctx, m[1]), one = url.searchParams.get('product'); if (one && cat.has(one)) return go(`/portal/c/${m[1]}/files/${one}`);
      const [boards, specs, asked] = await Promise.all([get.boards(ctx, m[1]), get.specs(ctx, m[1]), api.get(ctx.token, `${REQ}&company_id=eq.${m[1]}&kind=eq.file&order=created_at`)]), b = boards.find(x => x.id === url.searchParams.get('board'));
      const rows = [...new Set((b ? b.spec_lines : [...boards.flatMap(x => x.spec_lines), ...specs]).map(l => l.product_id))].filter(cat.has).sort((x, y) => cat.product(x).name.localeCompare(cat.product(y).name));
      return {title: 'CAD and files', body: v.files({company, rows, scope: b?.id, boards, cat, asked: new Map(asked.filter(live).flatMap(r => r.design_request_items.map(i => [i.product_id, r])))})};
    }],
    [`GET ${C}/files/([a-z0-9][a-z0-9-]{0,80})`, ({ctx, m}) => productPage(ctx, m[1], m[2])],
    [`POST ${C}/files/([a-z0-9][a-z0-9-]{0,80})`, async ({ctx, m, form}) => {
      studio(ctx, m[1]);
      try { const id = await api.rpc(ctx.token, 'ask_cal', {p_company: m[1], p_kind: 'file', p_board: form.board ? uuidOf(form.board) : null, p_ship_to: '', p_needed_by: day(form.needed_by), p_message: '', p_items: [{id: known(m[2]), label: cat.product(m[2]).name, what: text(form, 'what', 400)}], p_key: uuidOf(form.key)}); return go(`/portal/c/${m[1]}/requests/${id}`); }
      catch (e) { if (!retry(e)) throw e; return {...await productPage(ctx, m[1], m[2], e.message), status: e.status}; }
    }],
    [`GET ${C}/requests`, async ({ctx, m}) => { const company = studio(ctx, m[1]); return {title: 'Samples and requests', body: v.requests({company, rows: await api.get(ctx.token, `${REQ}&company_id=eq.${m[1]}&order=created_at.desc`)})}; }],
    [`GET ${C}/requests/new`, ({ctx, m, url}) => samplesPage(ctx, m[1], url.searchParams.get('board'))],
    [`POST ${C}/requests/new`, async ({ctx, m, form}) => {
      const page = await samplesPage(ctx, m[1], form.board, {form, key: form.key});
      try {
        const items = page.lines.map((l, i) => ({id: l.product_id, label: l.label || v.titleOf(cat, l.product_id, l.cfg), spec: l.spec, what: text(form, 'what_' + i, 400)})).filter(i => i.what), extra = text(form, 'what_extra', 400);
        if (extra) { const p = pick(form.extra, []); items.push({id: p.product, label: cat.product(p.product).name, what: extra}); }
        const id = await api.rpc(ctx.token, 'ask_cal', {p_company: m[1], p_kind: 'sample', p_board: form.board ? uuidOf(form.board) : null, p_ship_to: text(form, 'ship_to', 600), p_needed_by: day(form.needed_by), p_message: text(form, 'message', 4000), p_items: items, p_key: uuidOf(form.key)});
        return go(`/portal/c/${m[1]}/requests/${id}`);
      } catch (e) { if (!retry(e)) throw e; return {...await samplesPage(ctx, m[1], form.board, {form, key: form.key, error: e.message}), status: e.status}; }
    }],
    [`GET ${C}/requests/(${UUID})`, async ({ctx, m, visit}) => { const page = await requestPage(ctx, m[1], m[2]); if (visit) await seen(ctx, m[2]); return page; }],
    [`POST ${C}/requests/(${UUID})`, async ({ctx, m, form}) => { await requestPage(ctx, m[1], m[2]); return answer(ctx, m[2], form, e => requestPage(ctx, m[1], m[2], e), `/portal/c/${m[1]}/requests/${m[2]}`); }],

    ['GET /portal/team/samples', async ({ctx}) => { needStaff(ctx, 'rep'); const rows = await api.get(ctx.token, `${REQ},design_request_work!inner(assigned_to)&order=created_at.desc`); return {title: 'Samples and files', body: v.staffQueue({rows, mine: r => r.design_request_work.assigned_to === ctx.user.id})}; }],
    [`GET /portal/team/samples/(${UUID})`, async ({ctx, m, visit}) => { const page = await staffPage(ctx, m[1]); if (visit) await seen(ctx, m[1]); return page; }],
    [`POST /portal/team/samples/(${UUID})`, async ({ctx, m, form}) => { await staffPage(ctx, m[1]); return answer(ctx, m[1], form, e => staffPage(ctx, m[1], e), `/portal/team/samples/${m[1]}`); }],

    [`GET ${C}/brand`, async ({ctx, m, url}) => brandPage(ctx, m[1], {saved: url.searchParams.get('saved')})],
    [`POST ${C}/brand`, async ({ctx, m, form}) => {
      companyOf(ctx, m[1]);
      try {
        const logo = String(form.logo || '') || null; if (logo && !realImage(logo)) throw new HttpError(422, 'That logo is not a PNG, JPEG or WebP image under 200 KB.');
        await api.rpc(ctx.token, 'save_brand', {p_company: m[1], p_name: text(form, 'display_name', 120), p_tagline: text(form, 'tagline', 200), p_contact: text(form, 'contact', 400), p_accent: text(form, 'accent', 20) || 'forest', p_logo: logo, p_keep_logo: !logo && !form.remove_logo});
        return go(`/portal/c/${m[1]}/brand?saved=1`);
      } catch (e) { if (!retry(e)) throw e; return {...await brandPage(ctx, m[1], {error: e.message}), status: e.status}; }
    }],
  ];
  async function brandPage(ctx, id, extra) { const company = companyOf(ctx, id); if (company.kind === 'client') throw new HttpError(404, 'Not found, or you do not have access.'); return {title: 'Your brand', narrow: true, body: v.brand({company, b: await get.brand(ctx, id), owner: company.role === 'owner', ...extra})}; }
}
// the bytes have to be what the label says
function realImage(url) {
  const [, type, body] = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(url) || []; if (!body) return false;
  const b = Buffer.from(body, 'base64');
  return b.length <= 200 * 1024 && {png: b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), jpeg: b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, webp: b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'}[type];
}
