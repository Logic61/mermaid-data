/* ==========================================================================
   鲛人研究数据库 · 资料库（检索）
   依赖：data/schema.js、js/core.js（JR.*），本文件在 app.js 之前加载并注册页面。
   契约：render 只返回 HTML 字符串，不得访问 document；事件绑定与 DOM 更新在 mount。
   页面私有样式前缀：.db-（见 css/pages-db.css）
   ========================================================================== */
(function (global) {
  'use strict';

  var JR = global.JR;
  var S = JR.schema || {};
  var MAX_CMP = JR.compareMax || 4;

  /* ---------------------------------------------------------------- 常量 */
  var ERAS = JR.eras;
  var ERA_IDS = ERAS.map(function (e) { return e.id; });
  var ERA_BY_ID = {};
  ERAS.forEach(function (e) { ERA_BY_ID[e.id] = e; });

  var SORTS = [
    { id: 'year-asc', label: '年代早到晚' },
    { id: 'year-desc', label: '年代晚到早' },
    { id: 'title-asc', label: '题名 A 到 Z' },
    { id: 'kind', label: '类型分组' }
  ];
  var SORT_IDS = SORTS.map(function (s) { return s.id; });
  var DEFAULT_SORT = 'year-asc';

  var KIND_IDS = (S.kinds || []).map(function (k) { return k.id; });
  var CULTURE_IDS = (S.cultures || []).map(function (c) { return c.id; });
  var MEDIUM_IDS = (S.mediums || []).map(function (m) { return m.id; });
  var FACETS = ['kind', 'culture', 'era', 'medium', 'traits', 'narratives'];

  var SHAPE_TRAITS = (S.traits || []).filter(function (t) { return t.group === '形态'; });
  var ABILITY_TRAITS = (S.traits || []).filter(function (t) { return t.group === '能力'; });
  var NARRATIVE_TRAITS = (S.traits || []).filter(function (t) { return t.group === '叙事'; });
  var SHAPE_IDS = SHAPE_TRAITS.map(function (t) { return t.id; });
  var ABILITY_IDS = ABILITY_TRAITS.map(function (t) { return t.id; });
  var FEATURE_IDS = SHAPE_TRAITS.concat(ABILITY_TRAITS).map(function (t) { return t.id; });
  var NARRATIVE_IDS = NARRATIVE_TRAITS.map(function (t) { return t.id; });

  var EXPORT_COLUMNS = [
    { label: '题名', value: function (e) { return e.title; } },
    { label: '类型', value: function (e) { return JR.kindLabel(e.kind); } },
    { label: '谱系', value: function (e) { return e.culture || ''; } },
    { label: '年代', value: function (e) { return e.dateDisplay || e.eraLabel || ''; } },
    { label: '年份', value: function (e) { return e.year === null ? '' : e.year; } },
    { label: '作品', value: function (e) { return e.work || ''; } },
    { label: '作者', value: function (e) { return e.creator || ''; } },
    { label: '地区', value: function (e) { return e.region || ''; } },
    { label: '媒介', value: function (e) { return e.medium || ''; } },
    { label: '通名', value: function (e) { return e.term.primary || ''; } },
    { label: '异名', value: function (e) { return (e.term.variants || []).join('、'); } },
    { label: '原文', value: function (e) { return e.term.original || ''; } },
    { label: '形象与能力特征', value: function (e) { return (e.traits || []).map(JR.traitLabel).join('；'); } },
    { label: '叙事功能', value: function (e) { return (e.narratives || []).map(JR.narrativeLabel).join('；'); } },
    { label: '标签', value: function (e) { return (e.tags || []).join('、'); } },
    { label: '置信度', value: function (e) { return e.confidence || ''; } },
    { label: '引文', value: function (e) { return e.excerpt || ''; } },
    { label: '摘要', value: function (e) { return e.summary || ''; } }
  ];

  /* ---------------------------------------------------------------- 小工具 */
  function csv(value) {
    if (value === null || value === undefined || value === '') return [];
    return String(value).split(',').map(function (v) { return v.trim(); }).filter(function (v) { return !!v; });
  }
  function unique(list) {
    var out = [];
    list.forEach(function (v) { if (out.indexOf(v) < 0) out.push(v); });
    return out;
  }
  function onlyKnown(list, allowed) {
    return unique(list).filter(function (v) { return allowed.indexOf(v) >= 0; });
  }
  function listOf(v) { return Array.isArray(v) ? v : []; }
  function termOf(e) {
    return (e && e.term && typeof e.term === 'object')
      ? e.term
      : { primary: '', variants: [], original: '', note: '' };
  }
  function yearOf(e) {
    return (e && typeof e.year === 'number' && isFinite(e.year)) ? e.year : null;
  }
  function hasId(e, id) {
    return listOf(e.traits).indexOf(id) >= 0 || listOf(e.narratives).indexOf(id) >= 0;
  }

  function cloneState(st) {
    return {
      topic: st.topic,
      q: st.q,
      kind: st.kind.slice(),
      culture: st.culture.slice(),
      era: st.era.slice(),
      medium: st.medium.slice(),
      traits: st.traits.slice(),
      narratives: st.narratives.slice(),
      sort: st.sort
    };
  }

  function readState(params) {
    var p = params || {};
    return {
      topic: Object.prototype.hasOwnProperty.call(JR.topics, p.topic) ? p.topic : '',
      q: typeof p.q === 'string' ? p.q.trim().slice(0, 80) : '',
      kind: onlyKnown(csv(p.kind), KIND_IDS),
      culture: onlyKnown(csv(p.culture), CULTURE_IDS),
      era: onlyKnown(csv(p.era), ERA_IDS),
      medium: onlyKnown(csv(p.medium), MEDIUM_IDS),
      traits: onlyKnown(csv(p.traits), FEATURE_IDS),
      narratives: onlyKnown(csv(p.narratives), NARRATIVE_IDS),
      sort: SORT_IDS.indexOf(p.sort) >= 0 ? p.sort : DEFAULT_SORT
    };
  }

  function serializeState(st) {
    /* 所有键都显式给出，空值交给 JR.replaceQuery 删除，避免旧参数残留 */
    return {
      topic: st.topic,
      q: st.q || '',
      kind: st.kind.length ? st.kind.join(',') : '',
      culture: st.culture.length ? st.culture.join(',') : '',
      era: st.era.length ? st.era.join(',') : '',
      medium: st.medium.length ? st.medium.join(',') : '',
      traits: st.traits.length ? st.traits.join(',') : '',
      narratives: st.narratives.length ? st.narratives.join(',') : '',
      sort: st.sort !== DEFAULT_SORT ? st.sort : ''
    };
  }

  function activeFilterCount(st) {
    var n = (st.q ? 1 : 0) + (st.topic ? 1 : 0);
    FACETS.forEach(function (key) { if (st[key].length) n += 1; });
    return n;
  }

  /* ---------------------------------------------------------------- 检索 */
  function searchText(e) {
    var term = termOf(e);
    return [
      e.title || '',
      e.work || '',
      e.creator || '',
      term.primary || '',
      listOf(term.variants).join(' '),
      term.original || '',
      e.summary || '',
      listOf(e.tags).join(' '),
      e.excerpt || ''
    ].join(' ').toLowerCase();
  }

  function entryMatches(e, st) {
    if (st.topic && !JR.inTopic(e, st.topic)) return false;
    if (st.kind.length && st.kind.indexOf(e.kind) < 0) return false;
    if (st.culture.length && st.culture.indexOf(e.culture) < 0) return false;
    if (st.medium.length && st.medium.indexOf(e.medium) < 0) return false;
    if (st.era.length) {
      var y = yearOf(e);
      if (y === null) return false;
      var hit = st.era.some(function (id) {
        var era = ERA_BY_ID[id];
        return era ? (y >= era.min && y < era.max) : false;
      });
      if (!hit) return false;
    }
    var i;
    for (i = 0; i < st.traits.length; i += 1) {
      if (!hasId(e, st.traits[i])) return false;
    }
    for (i = 0; i < st.narratives.length; i += 1) {
      if (!hasId(e, st.narratives[i])) return false;
    }
    if (st.q && searchText(e).indexOf(st.q.toLowerCase()) < 0) return false;
    return true;
  }

  function filterEntries(st) {
    return JR.entries.filter(function (e) { return entryMatches(e, st); });
  }

  function countFor(facet, value, st) {
    var st2 = cloneState(st);
    if (facet === 'traits' || facet === 'narratives') {
      if (st2[facet].indexOf(value) < 0) st2[facet] = st2[facet].concat([value]);
    } else {
      st2[facet] = [value];
    }
    return filterEntries(st2).length;
  }

  function compareTitle(a, b) {
    return String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hans-CN');
  }

  function sortList(list, sortId) {
    var arr = list.slice();
    if (sortId === 'year-desc') {
      arr.sort(function (a, b) {
        var ya = yearOf(a); var yb = yearOf(b);
        if (ya === null) ya = -Infinity;
        if (yb === null) yb = -Infinity;
        if (ya !== yb) return yb - ya;
        return compareTitle(a, b);
      });
    } else if (sortId === 'title-asc') {
      arr.sort(compareTitle);
    } else if (sortId === 'kind') {
      var kindOrder = {};
      KIND_IDS.forEach(function (id, i) { kindOrder[id] = i; });
      arr.sort(function (a, b) {
        var ka = kindOrder[a.kind]; var kb = kindOrder[b.kind];
        if (ka === undefined) ka = 99;
        if (kb === undefined) kb = 99;
        if (ka !== kb) return ka - kb;
        return compareTitle(a, b);
      });
    } else {
      arr.sort(function (a, b) {
        var ya = yearOf(a); var yb = yearOf(b);
        if (ya === null) ya = Infinity;
        if (yb === null) yb = Infinity;
        if (ya !== yb) return ya - yb;
        return compareTitle(a, b);
      });
    }
    return arr;
  }

  function currentList(st) {
    return sortList(filterEntries(st), st.sort);
  }

  /* ---------------------------------------------------------------- 渲染：顶部检索与横向筛选 */
  function searchRowHtml(st) {
    return '<div class="db-searchrow">' +
      '<div class="search db-search">' + JR.icon('search') +
      '<label class="sr-only" for="db-q">关键词检索</label>' +
      '<input class="input" id="db-q" type="search" data-db-q autocomplete="off" placeholder="搜索题名、异名、引文等" value="' + JR.escAttr(st.q) + '">' +
      '</div>' +
      '<div class="db-searchrow__actions">' +
      '<label class="db-sort-label" for="db-sort">排序</label>' +
      '<select class="select db-sort" id="db-sort" data-db-sort>' +
      SORTS.map(function (s) {
        return '<option value="' + JR.escAttr(s.id) + '"' + (s.id === st.sort ? ' selected' : '') + '>' + JR.esc(s.label) + '</option>';
      }).join('') +
      '</select>' +
      '<button type="button" class="btn btn--sm btn--ghost db-export" data-db-export>' + JR.icon('download') + '导出 CSV</button>' +
      '</div>' +
      '</div>';
  }

  function facetRowHtml(label, inner, extraClass) {
    return '<div class="db-filter-row' + (extraClass ? ' ' + extraClass : '') + '" role="group" aria-label="' + JR.escAttr(label) + '">' +
      '<span class="db-filter-row__label">' + JR.esc(label) + '</span>' +
      '<div class="db-filter-row__chips">' + inner + '</div>' +
      '</div>';
  }

  function filtersHtml(st) {
    var kinds = (S.kinds || []).map(function (k) { return { id: k.id, label: k.label }; });
    var cultures = (S.cultures || []).map(function (c) { return { id: c.id, label: c.label }; });
    var mediums = (S.mediums || []).map(function (m) { return { id: m.id, label: m.label }; });
    var eras = ERAS.map(function (e) { return { id: e.id, label: e.label, desc: e.range }; });
    var coded = st.traits.length + st.narratives.length;

    return '<div class="db-filters">' +
      '<button class="db-expand" type="button" aria-expanded="false" data-db-expand>左右滑动筛选 · 展开全部</button>' +
      '<div class="db-filter-grid">' +
      facetRowHtml('类型', chipListHtml(kinds, 'kind', st, false)) +
      facetRowHtml('谱系', chipListHtml(cultures, 'culture', st, false)) +
      facetRowHtml('年代', chipListHtml(eras, 'era', st, true)) +
      facetRowHtml('媒介', chipListHtml(mediums, 'medium', st, false)) +
      '</div>' +
      '<details class="db-code-filters"' + (coded ? ' open' : '') + '>' +
      '<summary>形态、能力与叙事筛选<span class="db-code-filters__active" data-db-coded' + (coded ? '' : ' hidden') + '>已选 ' + coded + ' 项</span></summary>' +
      facetRowHtml('形态', chipListHtml(SHAPE_TRAITS, 'traits', st, true), 'db-filter-row--wide') +
      facetRowHtml('能力', chipListHtml(ABILITY_TRAITS, 'traits', st, true), 'db-filter-row--wide') +
      facetRowHtml('叙事', chipListHtml(NARRATIVE_TRAITS, 'narratives', st, true), 'db-filter-row--wide') +
      '</details></div>';
  }

  function resultBarHtml(listLength, st) {
    var active = activeFilterCount(st);
    return '<div class="db-resultbar">' +
      '<p class="count db-count" role="status" aria-live="polite" data-db-count>' + countHtml(listLength) + '</p>' +
      '<div class="db-resultbar__actions">' +
      '<span class="db-resultbar__hint" data-db-hint>' + (active ? '已启用 ' + active + ' 组筛选' : '可组合筛选，结果实时更新') + '</span>' +
      '<button type="button" class="btn btn--sm btn--ghost" data-db-reset' + (active ? '' : ' disabled') + '>清除全部筛选</button>' +
      '</div>' +
      '</div>';
  }

  /* ---------------------------------------------------------------- 渲染：筛选栏 */
  function chipHtml(facet, id, label, title, st) {
    var on = st[facet].indexOf(id) >= 0;
    var count = countFor(facet, id, st);
    return '<button type="button" class="chip db-chip' + (on ? ' is-on' : '') + '"' +
      ' data-facet="' + JR.escAttr(facet) + '" data-value="' + JR.escAttr(id) + '"' +
      ' aria-pressed="' + (on ? 'true' : 'false') + '"' +
      (title ? ' title="' + JR.escAttr(title) + '"' : '') + '>' +
      '<span class="db-chip__label">' + JR.esc(label) + '</span>' +
      '<span class="chip__count" data-chip-count>' + count + '</span>' +
      '</button>';
  }

  function chipListHtml(items, facet, st, withDesc) {
    return items.map(function (item) {
      return chipHtml(facet, item.id, item.label, withDesc ? item.desc : '', st);
    }).join('');
  }

  /* ---------------------------------------------------------------- 渲染：结果 */
  function compareButtonHtml(e, cmpOn) {
    return '<button type="button" class="btn btn--sm btn--ghost db-cmp-btn' + (cmpOn ? ' is-on' : '') + '"' +
      ' data-compare-toggle="' + JR.escAttr(e.id) + '"' +
      ' data-compare-title="' + JR.escAttr(e.title) + '"' +
      ' aria-pressed="' + (cmpOn ? 'true' : 'false') + '"' +
      ' aria-label="' + JR.escAttr((cmpOn ? '移出比较：' : '加入比较：') + e.title) + '">' +
      '<span data-compare-label>' + (cmpOn ? '已选' : '加入比较') + '</span>' +
      '</button>';
  }

  /* 三组编码分开排，读者才能一眼看出「长什么样」和「会做什么」「在故事里干什么」的区别 */
  function codeGroupHtml(label, mod, values) {
    if (!values.length) return '';
    return '<span class="code code--' + mod + '">' +
      '<span class="code__label">' + label + '</span>' +
      JR.esc(values.join('、')) +
      '</span>';
  }

  function rowCodesHtml(e) {
    var shape = [];
    var ability = [];
    listOf(e.traits).forEach(function (id) {
      if (SHAPE_IDS.indexOf(id) >= 0) shape.push(JR.traitLabel(id));
      else if (ABILITY_IDS.indexOf(id) >= 0) ability.push(JR.traitLabel(id));
    });
    var narrative = listOf(e.narratives).map(JR.narrativeLabel);
    return codeGroupHtml('形态', 'shape', shape) +
      codeGroupHtml('能力', 'ability', ability) +
      codeGroupHtml('叙事', 'narrative', narrative);
  }

  function rowNameHtml(e) {
    var term = termOf(e);
    var bits = [];
    if (term.primary) bits.push('<span class="db-row__name-main">' + JR.esc(term.primary) + '</span>');
    var variants = listOf(term.variants);
    if (variants.length) bits.push('<span class="db-row__name-alt">异名 ' + JR.esc(variants.join('、')) + '</span>');
    if (term.original) bits.push('<span class="db-row__name-orig">' + JR.esc(term.original) + '</span>');
    if (!bits.length) bits.push('<span class="muted">名称待核</span>');
    return bits.join('');
  }

  function rowHtml(e, st, cmpIds) {
    var yearText = e.dateDisplay || e.eraLabel || '年代待考';
    var nameHtml = rowNameHtml(e);
    var quote = e.excerpt || '';
    var culture = e.culture || '';
    var cultureHtml = culture
      ? '<span class="culture db-row__culture"><span class="dot ' + JR.escAttr(JR.cultureClass(culture)) + '"></span>' + JR.esc(culture) + '</span>'
      : '';
    var cmpOn = cmpIds.indexOf(e.id) >= 0;

    return '<li class="db-row" data-id="' + JR.escAttr(e.id) + '">' +
      '<span class="db-row__year">' + JR.esc(yearText) + '</span>' +
      '<div class="db-row__main">' +
      '<div class="db-row__head">' +
      '<a class="db-row__title serif" href="#/entry/' + encodeURIComponent(e.id) + '">' + JR.highlight(e.title, st.q) + '</a>' +
      '<span class="db-row__kind meta">' + JR.esc(JR.kindLabel(e.kind)) + '</span>' +
      '</div>' +
      '<p class="db-row__work meta">' +
      (e.work ? JR.esc(e.work) : '<span class="muted">出处待考</span>') +
      (e.creator ? '<span class="db-row__sep">·</span>' + JR.esc(e.creator) : '') +
      (e.eraLabel ? '<span class="db-row__sep">·</span>' + JR.esc(e.eraLabel) : '') +
      '</p>' +
      '<p class="db-row__name">' + nameHtml + '</p>' +
      (quote ? '<p class="db-row__quote">' + JR.highlight(quote, st.q) + '</p>' : '') +
      '<div class="db-row__codes">' + rowCodesHtml(e) + '</div>' +
      '</div>' +
      '<div class="db-row__aside">' +
      cultureHtml +
      compareButtonHtml(e, cmpOn) +
      '</div>' +
      '</li>';
  }

  function emptyResultHtml() {
    return '<div class="empty db-empty">' +
      '<p class="empty__title">没有符合当前条件的条目</p>' +
      '<p class="empty__text">可以减少筛选条件，或清除全部筛选后重新浏览资料库。</p>' +
      '<button type="button" class="btn btn--ghost" data-db-reset>清除全部筛选</button>' +
      '</div>';
  }

  function resultHtml(list, st, cmpIds) {
    if (!list.length) return emptyResultHtml();
    return '<h2 class="sr-only">检索结果</h2>' +
      '<ul class="db-list">' + list.map(function (e) {
        return rowHtml(e, st, cmpIds);
      }).join('') + '</ul>';
  }

  function countHtml(n) {
    return '共 <strong>' + n + '</strong> 条结果';
  }

  function cmpBarHtml(cmpIds) {
    var n = cmpIds.length;
    return '<div class="db-cmpbar" data-cmp-bar role="region" aria-label="比较台"' + (n ? '' : ' hidden') + '>' +
      '<div class="wrap db-cmpbar__inner">' +
      '<p class="db-cmpbar__label"><span data-cmp-label>已选 ' + n + ' / ' + MAX_CMP + ' 条</span>' +
      '<span class="db-cmpbar__hint">并置比较最多 ' + MAX_CMP + ' 条</span></p>' +
      '<div class="db-cmpbar__actions">' +
      '<a class="btn btn--solid btn--sm" href="#/compare">查看比较</a>' +
      '<button type="button" class="btn btn--ghost btn--sm" data-cmp-clear>清空</button>' +
      '</div>' +
      '</div>' +
      '</div>';
  }

  function emptyDataHtml() {
    return '<div class="empty db-empty db-empty--data">' +
      '<p class="empty__title">资料库尚无可检索的条目</p>' +
      '<p class="empty__text">条目正在整理与核对中。可先阅读研究说明，了解收录范围与编码方式，稍后重新载入本页。</p>' +
      '<a class="btn btn--ghost" href="#/about">阅读研究说明</a>' +
      '</div>';
  }

  /* ---------------------------------------------------------------- 页面定义 */
  var cleanupFns = [];

  JR.page('db', {
    title: '资料库',

    render: function (params) {
      var st = readState(params);
      var cmpIds = JR.compare.get();
      var head = '<section class="wrap section section--page db-page">' +
        '<h1 class="db-title">资料库</h1>' +
        (st.topic ? '<div class="db-topic" data-db-topic><strong>' + JR.esc(JR.topics[st.topic].title) + '</strong>' +
          (st.topic === 'tail-only' ? '未标记也可能因为原文没有说明。' : '按题名、通名、异名与原名收录。') +
          '<button type="button" class="quiet-link" data-topic-clear>移除限定</button></div>' : '') +
        (JR.entries.length ? '<div class="db-tools">' + searchRowHtml(st) + filtersHtml(st) + '</div>' : '');

      if (!JR.entries.length) {
        return head + emptyDataHtml() + cmpBarHtml(cmpIds) + '</section>';
      }

      var list = currentList(st);
      return head +
        '<div class="db-results">' +
        resultBarHtml(list.length, st) +
        '<div class="db-result db-result--list" data-db-result>' + resultHtml(list, st, cmpIds) + '</div>' +
        '</div>' +
        cmpBarHtml(cmpIds) +
        '</section>';
    },

    mount: function (root, params) {
      var st = readState(params);
      cleanupFns = [];
      var qTimer = null;

      function on(target, type, fn) {
        if (!target) return;
        target.addEventListener(type, fn);
        cleanupFns.push(function () { target.removeEventListener(type, fn); });
      }

      function syncCompare() {
        var ids = JR.compare.get();
        var has = {};
        ids.forEach(function (id) { has[id] = true; });
        Array.prototype.forEach.call(root.querySelectorAll('[data-compare-toggle]'), function (btn) {
          var id = btn.getAttribute('data-compare-toggle');
          var label = btn.getAttribute('data-compare-title') || '';
          var isOn = !!has[id];
          btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
          btn.classList.toggle('is-on', isOn);
          var textEl = btn.querySelector('[data-compare-label]');
          if (textEl) textEl.textContent = isOn ? '已选' : '加入比较';
          btn.setAttribute('aria-label', (isOn ? '移出比较：' : '加入比较：') + label);
        });
        var bar = root.querySelector('[data-cmp-bar]');
        if (bar) {
          var n = ids.length;
          bar.hidden = n === 0;
          var countEl = bar.querySelector('[data-cmp-count]');
          if (countEl) countEl.textContent = String(n);
          var labelEl = bar.querySelector('[data-cmp-label]');
          if (labelEl) labelEl.textContent = '已选 ' + n + ' / ' + MAX_CMP + ' 条';
          if (global.document && global.document.body) {
            global.document.body.classList.toggle('db-has-cmpbar', n > 0);
          }
        }
      }

      function updateChipStates() {
        Array.prototype.forEach.call(root.querySelectorAll('[data-facet]'), function (btn) {
          var facet = btn.getAttribute('data-facet');
          var value = btn.getAttribute('data-value');
          if (FACETS.indexOf(facet) < 0) return;
          var isOn = st[facet].indexOf(value) >= 0;
          btn.classList.toggle('is-on', isOn);
          btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
          var countEl = btn.querySelector('[data-chip-count]');
          if (countEl) countEl.textContent = String(countFor(facet, value, st));
        });
      }

      function syncResultBar() {
        var active = activeFilterCount(st);
        var coded = st.traits.length + st.narratives.length;
        var codedLabel = root.querySelector('[data-db-coded]');
        if (codedLabel) {
          codedLabel.textContent = '已选 ' + coded + ' 项';
          codedLabel.hidden = coded === 0;
        }
        var topic = root.querySelector('[data-db-topic]');
        if (topic) topic.hidden = !st.topic;
        var hint = root.querySelector('[data-db-hint]');
        if (hint) hint.textContent = active ? '已启用 ' + active + ' 组筛选' : '可组合筛选，结果实时更新';
        var reset = root.querySelector('[data-db-reset]');
        if (reset) reset.disabled = active === 0;
      }

      function syncAll() {
        var list = currentList(st);
        var resultEl = root.querySelector('[data-db-result]');
        if (resultEl) resultEl.innerHTML = resultHtml(list, st, JR.compare.get());
        var countEl = root.querySelector('[data-db-count]');
        if (countEl) countEl.innerHTML = countHtml(list.length);
        updateChipStates();
        syncResultBar();
        syncCompare();
        JR.replaceQuery(serializeState(st), 'db');
      }

      function resetAll() {
        st = readState({});
        var qInput = root.querySelector('[data-db-q]');
        if (qInput) qInput.value = '';
        var sortSel = root.querySelector('[data-db-sort]');
        if (sortSel) sortSel.value = DEFAULT_SORT;
        syncAll();
      }

      function exportCsv() {
        var list = currentList(st);
        if (!list.length) {
          JR.toast('当前筛选没有结果，未导出');
          return;
        }
        JR.download('鲛人数据库_筛选结果.csv', JR.toCsv(list, EXPORT_COLUMNS), 'text/csv;charset=utf-8');
        JR.toast('已导出 ' + list.length + ' 条结果');
      }

      function handleCompareToggle(btn) {
        var id = btn.getAttribute('data-compare-toggle');
        if (!id) return;
        if (JR.compare.has(id)) {
          JR.compare.remove(id);
          JR.toast('已移出比较');
        } else if (JR.compare.isFull()) {
          JR.toast('比较台最多 ' + MAX_CMP + ' 条，请先在比较页移出一条');
        } else {
          var next = JR.compare.add(id);
          JR.toast('已加入比较，当前 ' + next.length + ' 条');
        }
      }

      function handleChipClick(btn) {
        var facet = btn.getAttribute('data-facet');
        var value = btn.getAttribute('data-value');
        if (FACETS.indexOf(facet) < 0) return;
        var list = st[facet].slice();
        var i = list.indexOf(value);
        if (i >= 0) list.splice(i, 1);
        else list.push(value);
        st[facet] = list;
        syncAll();
      }

      /* 关键词 */
      var qInput = root.querySelector('[data-db-q]');
      if (qInput) {
        on(qInput, 'input', function () {
          clearTimeout(qTimer);
          qTimer = setTimeout(function () {
            st.q = qInput.value.trim().slice(0, 80);
            syncAll();
          }, 180);
        });
        on(qInput, 'keydown', function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            clearTimeout(qTimer);
            st.q = qInput.value.trim().slice(0, 80);
            syncAll();
          } else if (e.key === 'Escape') {
            qInput.value = '';
            st.q = '';
            syncAll();
          }
        });
      }

      /* 排序 */
      var sortSel = root.querySelector('[data-db-sort]');
      if (sortSel) {
        on(sortSel, 'change', function () {
          var v = sortSel.value;
          if (SORT_IDS.indexOf(v) >= 0) {
            st.sort = v;
            syncAll();
          }
        });
      }

      /* 点击委托：筛选片、比较、工具栏、行跳转 */
      on(root, 'click', function (e) {
        var target = e.target;
        if (!target || !target.closest) return;

        if (target.closest('[data-topic-clear]')) {
          st.topic = '';
          syncAll();
          qInput.focus();
          return;
        }
        var expand = target.closest('[data-db-expand]');
        if (expand) {
          var open = expand.closest('.db-filters').classList.toggle('is-expanded');
          expand.setAttribute('aria-expanded', String(open));
          expand.textContent = open ? '收起筛选选项' : '左右滑动筛选 · 展开全部';
          return;
        }
        var chip = target.closest('[data-facet]');
        if (chip) { handleChipClick(chip); return; }

        var cmpToggle = target.closest('[data-compare-toggle]');
        if (cmpToggle) { handleCompareToggle(cmpToggle); return; }

        var reset = target.closest('[data-db-reset]');
        if (reset) { resetAll(); return; }

        var exportBtn = target.closest('[data-db-export]');
        if (exportBtn) { exportCsv(); return; }

        var cmpClear = target.closest('[data-cmp-clear]');
        if (cmpClear) {
          JR.compare.clear();
          JR.toast('已清空比较台');
          return;
        }

        if (target.closest('a, button, input, select, label')) return;

        var row = target.closest('.db-row');
        if (row) {
          var link = row.querySelector('a[href^="#/entry/"]');
          if (link && !global.getSelection().toString()) link.click();
        }
      });

      /* 比较状态变化 */
      on(global, 'jr:compare', syncCompare);
      on(global, 'storage', function (e) {
        if (e && e.key === 'jr-compare-v1') syncCompare();
      });

      cleanupFns.push(function () { clearTimeout(qTimer); });

      /* 初次同步：URL 已由路由提供，不重写；仅校正比较态与控件值 */
      syncCompare();
      syncResultBar();
      if (qInput) qInput.value = st.q;
      if (sortSel) sortSel.value = st.sort;
      Array.prototype.forEach.call(root.querySelectorAll('.db-filter-row__chips'), function (row) {
        var active = row.querySelector('.is-on');
        if (active && row.scrollWidth > row.clientWidth) {
          row.scrollLeft = active.getBoundingClientRect().left - row.getBoundingClientRect().left - 4;
        }
      });
    },

    unmount: function () {
      cleanupFns.forEach(function (fn) {
        try { fn(); } catch (err) {}
      });
      cleanupFns = [];
      if (global.document && global.document.body) {
        global.document.body.classList.remove('db-has-cmpbar');
      }
    }
  });
})(window);
