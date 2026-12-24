// A saved form often leads to a page that looks the same as before. This says once, at the top of that page, what just
// happened. The browser is handed only the name of a sentence below, never text, so nothing can be written into the page.
// A form that is not listed says nothing: its page already shows the result, or has its own message.
const ID = '[0-9a-f-]{36}', C = `/portal/c/${ID}`, T = '/portal/team', A = '/portal/admin', W = '/portal/website';
const list = [
  // clients, designers and dealers
  [`${C}/p/${ID}/submit`, 'asked', 'Your request is with the Cal Ergonomics team. You can follow it here.'],
  [`${C}/r/${ID}/answer`, 'answered', 'Your answer is saved. Your rep sees it on their dashboard.'],
  [`${C}/r/${ID}/message`, 'wrote', 'Message sent. Your rep sees it on their dashboard.'],
  [`${C}/people/invite`, 'invited', 'Invitation saved. No email is sent yet, so tell them yourself.'],
  [`${C}/people/revoke`, 'uninvited', 'Invitation cancelled.'],
  [`${C}/people/remove`, 'left', 'Removed from the company.'],
  [`${C}/trade`, 'applied', 'Application sent. Cal Ergonomics reviews it.'],
  [`${C}/(requests|service|files)/[a-z0-9-]+`, 'sent', 'Sent. Your rep sees it on their dashboard.'],
  [`${C}/boards/${ID}/project`, 'from-board', 'Project made from your board. Check it, then ask Cal for a quote. The board stays as it is.'],
  [`${C}/boards/${ID}/remove`, 'board-off', 'Board removed.'],
  [`${C}/compare`, 'compared', 'Comparison saved.'],
  [`${C}/compare/${ID}/remove`, 'compare-off', 'Comparison removed.'],
  [`${C}/quotes`, 'quoted', 'Quote created. Set your selling prices, then issue it.'],
  [`${C}/quotes/${ID}/revise`, 'revised', 'New revision started. Your customer still has the issued one.'],
  // the Cal team
  [`${T}/r/${ID}/claim`, 'taken', 'This request is yours. The client sees that a rep has it.'],
  [`${T}/r/${ID}/update`, 'told', 'Update posted. The client sees it in their account.'],
  [`${T}/r/${ID}/note`, 'noted', 'Note saved. Only the Cal team can see it.'],
  [`${T}/r/${ID}/proposal`, 'drafted', 'Draft saved. The client can’t see it until you send it.'],
  [`${T}/r/${ID}/send`, 'proposed', 'Proposal sent. The client sees it in their account.'],
  [`${T}/r/${ID}/order`, 'ordered', 'Order saved. The client sees it in their account.'],
  [`${T}/r/${ID}/forecast`, 'forecast', 'Forecast saved.'],
  [`${T}/r/${ID}/follow`, 'follow', 'Follow-up updated.'],
  [`${T}/r/${ID}/close`, 'closed', 'Closed. It is under Closed in the pipeline.'],
  [`${T}/(r/${ID}/hand-over|pipeline/${ID}/give|checkins/${ID}/give)`, 'given', 'Handed over.'],
  [`${T}/samples/${ID}`, 'served', 'Saved. The studio sees your answer.'],
  [`${T}/service/${ID}`, 'served-too', 'Saved. The client sees your answer.'],
  [`${T}/inbox/new`, 'logged-in', 'Logged. It counts in the inbox until somebody replies.'],
  [`${T}/pipeline/fill/(request|deal)/${ID}`, 'filled', 'Saved. The list shows what is still missing.'],
  [`${T}/pipeline/new`, 'added', 'Project added to the pipeline.'],
  [`${T}/(pipeline|checkins)/${ID}/take`, 'mine', 'This is yours now.'],
  [`${T}/(pipeline|checkins)/${ID}/log`, 'logged', 'Contact logged.'],
  [`${T}/(pipeline|checkins)/${ID}/save`, 'saved', 'Saved.'],
  [`${T}/pipeline/${ID}/move`, 'linked', 'Linked. The project now continues as this request.'],
  [`${T}/checkins/new`, 'firm', 'Firm added to your list.'],
  [`${T}/checkins/${ID}/archive`, 'firm-off', 'Taken off your list. The history is kept.'],
  [`${T}/checkins/${ID}/restore`, 'firm-on', 'Back on your list.'],
  [`${T}/memory/${ID}/lesson`, 'lesson', 'Saved to quote memory.'],
  [`${T}/memory/past/${ID}/finish`, 'kept', 'Added. These prices now count in quote memory.'],
  [`${T}/memory/past/${ID}/remove`, 'unkept', 'List removed.'],
  [`${T}/dealers/${ID}/prices`, 'priced', 'Draft created. The dealer can’t see it.'],
  [`${T}/prices/${ID}/submit`, 'submitted', 'Sent to an admin for approval.'],
  [`(${T}|${A})/prices/${ID}/withdraw`, 'withdrawn', 'Withdrawn. The dealer can no longer use these prices.'],
  [`${T}/dealer-quotes/${ID}/message`, 'replied', 'Reply sent. The dealer sees it with the quote.'],
  [`${T}/leads/${ID}/people`, 'person', 'Person saved.'],
  [`${T}/leads/${ID}/people/${ID}/remove`, 'person-off', 'Person removed.'],
  [`(${T}|${A})/mail/disconnect`, 'unplugged', 'Mailbox disconnected.'],
  [`${T}/mail/(unskip|${ID})`, 'filed', 'Saved.'],
  // admins
  [`${A}/grant`, 'granted', 'Access given. It counts from their next page.'],
  [`${A}/revoke`, 'revoked', 'Access removed. It ends at once.'],
  [`${A}/trade`, 'decided', 'Decision saved. The company sees it in its settings.'],
  [`${A}/trade/end`, 'ended', 'Trade access ended.'],
  [`${A}/dealer-rep`, 'rep-set', 'The dealer’s rep is saved.'],
  [`${A}/editor`, 'editor-set', 'Website access changed.'],
  [`${A}/prices/${ID}/review`, 'reviewed', 'Decision saved. The rep sees it.'],
  [`${A}/commission/rate`, 'rate', 'Rate saved.'],
  [`${A}/commission/pay`, 'paid', 'Payment recorded.'],
  [`${A}/commission/void`, 'voided', 'Entry cancelled. It stays in the list, crossed out.'],
  [`${A}/rules`, 'rules', 'Sales rules saved. They count for everyone from now.'],
  [`${A}/agents/[a-z-]+`, 'agent', 'Rules saved as a new version.'],
  // the website, and a person's own account
  [`${W}/catalogs/${ID}/(answer|items/(new|${ID})(/match)?)`, 'catalog', 'Saved in this draft. The website has not changed.'],
  [`${W}/catalogs/${ID}/discard`, 'discarded', 'Catalog discarded. The website has not changed.'],
  ['/portal/password', 'password', 'Your password is changed. Your other devices are signed out.'],
  ['/portal/security/verify', 'two-step', 'Two-step sign-in is on.'],
].map(([path, name, text]) => ({re: new RegExp(`^${path}$`), name, text}));
const texts = new Map(list.map(x => [x.name, x.text]));

export const saidFor = path => list.find(x => x.re.test(path))?.name || '';
export const saidText = name => texts.get(name) || '';
export const saidIn = req => /(?:^|;\s*)cal_portal_said=([a-z-]+)/.exec(req.headers.cookie || '')?.[1] || '';
export const saidCookie = (name, secure) => `cal_portal_said=${name}; Path=/portal; Max-Age=${name ? 60 : 0}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
