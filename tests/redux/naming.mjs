export function names(domain) {
  const words = domain
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .split('_');
  return { domain, key: words[0].toLowerCase() + words.slice(1).join(''), prefix: words.join('_').toUpperCase() };
}

export function mapping(domain) {
  const { prefix } = names(domain);
  const plural = /[^aeiou]y$/i.test(domain) ? domain.slice(0, -1) + 'ies' : /(s|x|z|ch|sh)$/i.test(domain) ? domain + 'es' : domain + 's';
  return [
    ['List', 'list' + plural, 'get' + domain + 'List', 'GET_' + prefix + '_LIST'],
    ['Detail', 'get' + domain, 'get' + domain + 'Detail', 'GET_' + prefix + '_DETAIL'],
    ...['create', 'update', 'delete'].map(verb => [verb, verb + domain, verb + domain, verb.toUpperCase() + '_' + prefix]),
    ['Clear', null, 'clear' + domain + 'List', 'CLEAR_' + prefix + '_LIST'],
    ['clearError', null, 'clearError', 'CLEAR_ERROR'],
    ['resetSubmit', null, 'resetSubmit', 'RESET_SUBMIT'],
    ['initData', null, 'initData', 'INIT_DATA']
  ].map(([kind, id, action, constant]) => ({ kind, id, action, constant, type: prefix + '_' + constant, api: id ? action + 'Api' : null }));
}

export function recognize(name, rows, domain) {
  const exact = rows.find(r => [r.action, r.api, r.id, r.constant, r.type].includes(name) || (r.id && name === r.id + 'Api'));
  if (exact) return exact;
  const short = name.replace(/Api$/, '').replaceAll(names(domain).prefix, '').replaceAll(domain, '').replaceAll('_', '').toLowerCase();
  const aliases = {
    list: 'List',
    getlist: 'List',
    gets: 'List',
    fetchlist: 'List',
    get: 'Detail',
    detail: 'Detail',
    getdetail: 'Detail',
    create: 'create',
    add: 'create',
    update: 'update',
    edit: 'update',
    delete: 'delete',
    remove: 'delete',
    clear: 'Clear',
    clearlist: 'Clear'
  };
  return rows.find(r => r.kind === aliases[short]);
}
