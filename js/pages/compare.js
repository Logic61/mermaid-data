/* ==========================================================================
   鲛人研究数据库 · 并置比较
   依赖：data/schema.js、js/core.js（JR.*）。render 返回纯 HTML 字符串。
   页面私有样式前缀：.cmp-（见 css/pages-db.css）
   ========================================================================== */
(function (global) {
  'use strict';

  var JR = global.JR;
  var S = JR.schema || {};
  var MAX_CMP = JR.compareMax || 4;
  var GROUP_ORDER = ['形态', '能力', '叙事'];

  var ERAS = JR.eras;

  var PRESETS = [
    {
      id: 'pearl-weave',
      label: '泣珠与织绡',
      desc: '从赋注到志怪与类书，看看哪些记载写了织绡，哪些写了泣珠。',
      ids: ['b_tears_pearl', 'b_weave_silk']
    },
    {
      id: 'siren-shift',
      label: '塞壬变形',
      desc: '从人首鸟身到鱼尾人形，比较塞壬形象在文本与图像传统中的形态迁移。',
      ids: ['m_bird_body', 'b_siren_song', 'm_fish_tail']
    },
    {
      id: 'love-sacrifice',
      label: '爱情与牺牲',
      desc: '跨类之爱以失声、化沫或死亡告终的叙事组。',
      ids: ['b_love_human', 'b_sacrifice_foam', 'f_love_sacrifice', 'b_voice_trade']
    },
    {
      id: 'ecology',
      label: '生态受难',
      desc: '作为环境破坏、污染与开发受害者的当代形象。',
      ids: ['b_ecology', 'f_ecology']
    }
  ];

  var GROUP_TRAITS = {};
  GROUP_ORDER.forEach(function (g) {
    GROUP_TRAITS[g] = (S.traits || []).filter(function (t) { return t.group === g; });
  });

  var cleanupFns = [];

  /* ---------------------------------------------------------------- 小工具 */
  function listOf(v) { return Array.isArray(v) ? v : []; }
  function termOf(e) {
    return (e && e.term && typeof e.term === 'object')
      ? e.term
      : { primary: '', variants: [], original: '', note: '' };
  }
  function yearOf(e) {
    return (e && typeof e.year === 'number' && isFinite(e.year)) ? e.year : null;
  }
  function yearText(e) { return e.dateDisplay || '年代待考'; }
  function pad2(n) {
    var s = String(n);
    while (s.length < 2) s = '0' + s;
    return s;
  }
  function csv(value) {
    if (value === null || value === undefined || value === '') return [];
    return String(value).split(',').map(function (v) { return v.trim(); }).filter(function (v) { return !!v; });
  }
  function todayText() {
    var d = new Date();
    return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
  }
  function markSet(e) {
    var set = {};
    listOf(e.traits).forEach(function (id) { set[id] = true; });
    listOf(e.narratives).forEach(function (id) { set[id] = true; });
    return set;
  }

  /* ---------------------------------------------------------------- 选择集 */
  function resolveEntries(params) {
    var p = params || {};
    var presetId = p.preset || (p.traits === 'm_bird_body' ? 'siren-shift' : '');
    var preset = PRESETS.find(function (item) { return item.id === presetId; });
    if (preset && p.ids === undefined) return presetEntries(preset);
    var ids = p.ids !== undefined ? csv(p.ids) : JR.compare.get();
    var seen = {};
    var out = [];
    ids.forEach(function (id) {
      if (seen[id]) return;
      seen[id] = true;
      var e = JR.byId(id);
      if (e && out.length < MAX_CMP) out.push(e);
    });
    return out;
  }

  function entrySearchText(e) {
    var term = termOf(e);
    return [
      e.title || '', e.work || '', e.creator || '',
      term.primary || '', listOf(term.variants).join(' '), term.original || '',
      listOf(e.tags).join(' ')
    ].join(' ').toLowerCase();
  }

  function presetEntries(preset) {
    var scored = [];
    JR.entries.forEach(function (e) {
      var score = 0;
      preset.ids.forEach(function (id) {
        if (listOf(e.traits).indexOf(id) >= 0 || listOf(e.narratives).indexOf(id) >= 0) score += 1;
      });
      if (score > 0) scored.push({ e: e, score: score });
    });
    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var ya = yearOf(a.e); var yb = yearOf(b.e);
      if (ya === null) ya = 9999;
      if (yb === null) yb = 9999;
      return ya - yb;
    });
    return scored.slice(0, MAX_CMP).map(function (item) { return item.e; })
      .sort(function (a, b) { return yearOf(a) - yearOf(b); });
  }

  function eraGroups() {
    var groups = ERAS.map(function (era) { return { id: era.id, label: era.label, entries: [] }; });
    var undated = { id: 'undated', label: '未编年', entries: [] };
    var byId = {};
    groups.forEach(function (g) { byId[g.id] = g; });
    JR.entries.forEach(function (e) {
      var y = yearOf(e);
      if (y === null) { undated.entries.push(e); return; }
      var placed = false;
      ERAS.forEach(function (era) {
        if (!placed && y >= era.min && y < era.max) {
          byId[era.id].entries.push(e);
          placed = true;
        }
      });
      if (!placed) undated.entries.push(e);
    });
    groups.push(undated);
    return groups.filter(function (g) { return g.entries.length; });
  }

  /* ---------------------------------------------------------------- 矩阵数据 */
  function buildMatrix(entries) {
    var sets = entries.map(markSet);
    var groups = [];
    GROUP_ORDER.forEach(function (group) {
      var rows = [];
      GROUP_TRAITS[group].forEach(function (trait) {
        var has = sets.map(function (set) { return !!set[trait.id]; });
        var hasCount = has.filter(Boolean).length;
        if (!hasCount) return;
        rows.push({
          id: trait.id,
          group: group,
          label: trait.label,
          desc: trait.desc,
          has: has,
          hasCount: hasCount,
          diff: hasCount > 0 && hasCount < entries.length
        });
      });
      if (rows.length) {
        var counts = entries.map(function (e, i) {
          var n = 0;
          GROUP_TRAITS[group].forEach(function (t) { if (sets[i][t.id]) n += 1; });
          return n;
        });
        groups.push({ id: group, rows: rows, total: GROUP_TRAITS[group].length, counts: counts });
      }
    });
    var common = [];
    var diff = [];
    groups.forEach(function (g) {
      g.rows.forEach(function (row) {
        if (row.hasCount === entries.length) common.push(row);
        else diff.push(row);
      });
    });
    return { groups: groups, common: common, diff: diff, sets: sets };
  }

  function summaryPanel(title, rows, note, emptyText) {
    var body = rows.length
      ? '<div class="tag-list cmp-summary__tags">' + rows.map(function (row) {
        var href = row.group === '叙事' ? JR.buildHash('db', { narratives: row.id }) : JR.buildHash('db', { traits: row.id });
        return '<a class="tag tag--ghost cmp-summary__tag" href="' + JR.escAttr(href) + '">' +
          '<span class="cmp-summary__group">' + JR.esc(row.group) + '</span>' + JR.esc(row.label) +
          '</a>';
      }).join('') + '</div>'
      : '<p class="muted cmp-summary__empty">' + JR.esc(emptyText) + '</p>';
    return '<div class="panel cmp-summary__panel">' +
      '<p class="panel-title">' + JR.esc(title) + '<span class="cmp-summary__n mono">' + rows.length + ' 项</span></p>' +
      (note ? '<p class="caption cmp-summary__note">' + JR.esc(note) + '</p>' : '') +
      body +
      '</div>';
  }

  /* ---------------------------------------------------------------- 渲染：页头 */
  function pageHeadHtml(count, compareMode) {
    return '<header class="cmp-head">' +
      '<p class="kicker">比较</p>' +
      '<div class="cmp-head__row">' +
      '<div class="cmp-head__text">' +
      '<h1 class="display display--sm">并置比较</h1>' +
      '<p class="lede cmp-head__lede">' +
      (compareMode
        ? '逐项对照形态、能力和叙事。未标记的特征，可能只是原文没有提及。'
        : '选择 2 至 4 条记录，对照形态、能力和叙事。也可以从下方的主题开始。') +
      '</p>' +
      '</div>' +
      '<p class="cmp-head__meta meta" aria-live="polite">' + (compareMode
        ? '当前并置 <strong class="num">' + count + '</strong> 条'
        : '已选 <strong class="num" data-cmp-chosen-n>' + count + '</strong> / ' + MAX_CMP + ' 条') +
      '<span class="cmp-head__meta-sub">资料库共 ' + JR.entries.length + ' 条</span></p>' +
      '</div>' +
      '</header>';
  }

  function emptyDataHtml() {
    return '<div class="empty cmp-empty" role="group" aria-labelledby="cmp-empty-title">' +
      '<p class="empty__title" id="cmp-empty-title">资料库尚无可比较的条目</p>' +
      '<p class="empty__text">条目正在整理与核对中。可先回到资料库或阅读研究说明，稍后重新载入本页。</p>' +
      '<div class="btn-group">' +
      '<a class="btn btn--ghost" href="#/db">前往资料库</a>' +
      '<a class="btn btn--ghost" href="#/about">阅读研究说明</a>' +
      '</div>' +
      '</div>';
  }

  /* ---------------------------------------------------------------- 渲染：选择器 */
  function presetHtml(preset, entries) {
    var enough = entries.length >= 2;
    var list = entries.length
      ? '<ul class="cmp-preset__list">' + entries.map(function (e) {
        return '<li><span class="mono cmp-preset__year">' + JR.esc(yearText(e)) + '</span>' +
          '<span class="cmp-preset__t">' + JR.esc(e.title) + '</span></li>';
      }).join('') + '</ul>'
      : '<p class="muted cmp-preset__empty">当前资料库中没有命中该组特征的条目。</p>';
    return '<div class="panel cmp-preset">' +
      '<p class="cmp-preset__title serif">' + JR.esc(preset.label) + '</p>' +
      '<p class="cmp-preset__desc">' + JR.esc(preset.desc) + '</p>' +
      list +
      '<p class="caption cmp-preset__count">入选 ' + entries.length + ' 条' +
      (enough ? '' : '，不足 2 条，暂不可比较') + '</p>' +
      '<button type="button" class="btn btn--sm btn--ghost cmp-preset__btn" data-cmp-preset="' + JR.escAttr(preset.id) + '"' +
      (enough ? '' : ' disabled') + '>' + (enough ? '载入此组' : '暂不可用') + '</button>' +
      '</div>';
  }

  function pickRowHtml(e, selected) {
    var term = termOf(e);
    var on = selected.indexOf(e.id) >= 0;
    var full = selected.length >= MAX_CMP;
    var meta = '<span class="mono">' + JR.esc(yearText(e)) + '</span>' +
      (e.work ? ' · ' + JR.esc(e.work) : '') +
      (e.culture ? ' · ' + JR.esc(e.culture) : '') +
      (e.kind ? ' · ' + JR.esc(JR.kindLabel(e.kind)) : '');
    return '<li class="cmp-pick-row" data-cmp-pick-row data-search="' + JR.escAttr(entrySearchText(e)) + '">' +
      '<label class="check cmp-pick__label">' +
      '<input type="checkbox" data-cmp-pick value="' + JR.escAttr(e.id) + '"' +
      (on ? ' checked' : '') + (!on && full ? ' disabled' : '') + '>' +
      '<span class="cmp-pick__body">' +
      '<span class="cmp-pick__title serif">' + JR.esc(e.title) + '</span>' +
      '<span class="cmp-pick__meta meta">' + meta + '</span>' +
      (term.primary ? '<span class="cmp-pick__term meta">通名 ' + JR.esc(term.primary) + '</span>' : '') +
      '</span>' +
      '</label>' +
      '</li>';
  }

  function browserGroupsHtml(selected) {
    return eraGroups().map(function (group) {
      return '<div class="cmp-group" data-cmp-group>' +
        '<p class="cmp-group__head"><span class="cmp-group__title">' + JR.esc(group.label) + '</span>' +
        '<span class="cmp-group__n mono">' + group.entries.length + '</span></p>' +
        '<ul class="cmp-group__list">' + group.entries.map(function (e) {
          return pickRowHtml(e, selected);
        }).join('') + '</ul>' +
        '</div>';
    }).join('');
  }

  function chosenListHtml(entries) {
    if (!entries.length) return '';
    return entries.map(function (e, i) {
      return '<li class="cmp-chosen__item">' +
        '<span class="cmp-chosen__order mono">' + pad2(i + 1) + '</span>' +
        '<a class="cmp-chosen__title serif" href="#/entry/' + encodeURIComponent(e.id) + '">' + JR.esc(e.title) + '</a>' +
        '<span class="cmp-chosen__meta meta mono">' + JR.esc(yearText(e)) + '</span>' +
        '<button type="button" class="cmp-chosen__remove" data-cmp-unpick="' + JR.escAttr(e.id) + '"' +
        ' aria-label="' + JR.escAttr('移出已选：' + e.title) + '">' + JR.icon('close') + '</button>' +
        '</li>';
    }).join('');
  }

  function selectorPageHtml(entries) {
    var selected = entries.map(function (e) { return e.id; });
    var presets = PRESETS.map(function (p) { return presetHtml(p, presetEntries(p)); }).join('');
    return '<section class="wrap section section--page cmp-page">' +
      pageHeadHtml(entries.length, false) +
      '<div class="cmp-pick">' +
      '<div class="cmp-pick__main">' +
      '<section class="cmp-presets" aria-labelledby="cmp-presets-title">' +
      '<div class="cmp-sec-head">' +
      '<h2 class="cmp-sec-title" id="cmp-presets-title">预设比较组</h2>' +
      '<p class="caption">按主题选出代表条目，载入后可以增删。</p>' +
      '</div>' +
      '<div class="cmp-presets__grid">' + presets + '</div>' +
      '</section>' +
      '<section class="cmp-browser" aria-labelledby="cmp-browser-title">' +
      '<div class="cmp-sec-head cmp-browser__head">' +
      '<h2 class="cmp-sec-title" id="cmp-browser-title">从资料库选择条目</h2>' +
      '<p class="count"><strong data-cmp-chosen-n>' + selected.length + '</strong> / ' + MAX_CMP + ' 已选</p>' +
      '</div>' +
      '<div class="field cmp-search">' +
      '<label class="field-label" for="cmp-q">搜索条目</label>' +
      '<div class="search">' + JR.icon('search') +
      '<input class="input" id="cmp-q" type="search" data-cmp-q autocomplete="off" placeholder="例如：鲛人、塞壬、安徒生">' +
      '</div>' +
      '<p class="caption cmp-search__hint">可检索题名、作品、作者与异名。最多同时选择 ' + MAX_CMP + ' 条。</p>' +
      '</div>' +
      '<div class="cmp-groups" data-cmp-groups>' + browserGroupsHtml(selected) + '</div>' +
      '<p class="cmp-noresult muted" data-cmp-noresult hidden>没有匹配的条目，可以换一个关键词。</p>' +
      '</section>' +
      '</div>' +
      '<aside class="cmp-chosen panel" tabindex="-1" aria-label="已选条目">' +
      '<p class="panel-title">已选条目<span class="cmp-chosen__n mono" data-cmp-chosen-count>' + selected.length + '</span><span class="muted"> / ' + MAX_CMP + '</span></p>' +
      '<ol class="cmp-chosen__list" data-cmp-chosen-list>' + chosenListHtml(entries) + '</ol>' +
      '<p class="cmp-chosen__empty muted" data-cmp-chosen-empty' + (entries.length ? ' hidden' : '') + '>尚未选择条目，至少选择 2 条后可开始比较。</p>' +
      '<div class="cmp-chosen__actions">' +
      '<button type="button" class="btn btn--solid" data-cmp-start' + (entries.length >= 2 ? '' : ' disabled') + '>开始比较</button>' +
      '<button type="button" class="btn btn--ghost" data-cmp-clear-sel>清空选择</button>' +
      '</div>' +
      '<p class="caption cmp-chosen__note">选择会保存在本机浏览器中，并在「并置比较」入口显示数量。</p>' +
      '</aside>' +
      '<div class="cmp-bottom"><button type="button" class="quiet-link" data-show-chosen>已选 <strong data-cmp-chosen-n>' + selected.length + '</strong> / 4 · 查看</button>' +
      '<button type="button" class="btn btn--solid" data-cmp-start disabled>开始比较</button></div>' +
      '</div>' +
      '</section>';
  }

  /* ---------------------------------------------------------------- 渲染：比较视图 */
  function printHeadHtml(entries) {
    return '<div class="cmp-print-head" aria-hidden="true">' +
      '<p class="cmp-print-head__project">从鲛人到美人鱼 · 跨文化形象研究数据库</p>' +
      '<p class="cmp-print-head__title">并置比较：' + entries.map(function (e) { return JR.esc(e.title); }).join(' / ') + '</p>' +
      '<p class="cmp-print-head__meta">共 ' + entries.length + ' 条 · 生成日期：' + JR.esc(todayText()) + '</p>' +
      '</div>';
  }

  function toolbarHtml(preview) {
    return '<div class="cmp-toolbar" role="toolbar" aria-label="比较操作">' +
      '<div class="cmp-toolbar__group">' +
      '<button type="button" class="btn btn--sm btn--ghost" data-cmp-edit>' + JR.icon('back') + '调整条目</button>' +
      (preview ? '<a class="btn btn--sm btn--ghost" href="#/compare">我的选择</a>' :
        '<button type="button" class="btn btn--sm btn--ghost" data-cmp-clear>清空</button>') +
      '<button type="button" class="btn btn--sm btn--ghost" data-cmp-share>复制分享链接</button>' +
      '<button type="button" class="btn btn--sm btn--ghost" data-cmp-print>' + JR.icon('print') + '打印</button>' +
      '<button type="button" class="btn btn--sm btn--ghost" data-cmp-export>' + JR.icon('download') + '导出 CSV</button>' +
      '</div>' +
      '<div class="cmp-toolbar__group cmp-toolbar__group--end">' +
      '<label class="check cmp-diff">' +
      '<input type="checkbox" data-cmp-diff> <span>仅显示差异</span>' +
      '</label>' +
      '</div>' +
      '</div>';
  }

  // 窄屏表头用短题名，读屏标签、条目链接和展开的摘要保留完整题名。
  function columnTitle(entry) {
    var brief = {
      'gl-odysseus-siren-vase': '「塞壬画家」陶罐',
      'gl-ovid-metamorphoses-sirens': '《变形记》卷五',
      'gl-physiologus-siren': '《Physiologus》',
      'gl-bern-physiologus-siren': '伯尔尼抄本中的鱼尾塞壬',
      'cn-wudufu-liukui': '《吴都赋》及刘逵注',
      'cn-taipingyulan-jiaoren': '《太平御览》鲛人条'
    };
    return brief[entry.id] || entry.title;
  }
  function columnHeadHtml(entry, compact) {
    return '<th scope="col" class="cmp-table__col">' +
      '<a class="cmp-table__title serif" href="#/entry/' + encodeURIComponent(entry.id) +
      '" aria-label="' + JR.escAttr(entry.title) + '">' + JR.esc(compact ? columnTitle(entry) : entry.title) + '</a>' +
      '<span class="cmp-table__meta meta"><span class="mono">' + JR.esc(yearText(entry)) + '</span>' +
      (entry.culture ? ' · ' + JR.esc(entry.culture) : '') +
      (entry.kind ? ' · ' + JR.esc(JR.kindLabel(entry.kind)) : '') + '</span>' +
      '<button type="button" class="cmp-table__remove" data-cmp-remove="' + JR.escAttr(entry.id) + '"' +
      ' aria-label="' + JR.escAttr('从比较中移出：' + entry.title) + '">移出</button>' +
      '</th>';
  }

  function initialPair(entries) {
    // 对照鸟身与鱼尾时，首屏各展示一个，不必先切换列。
    var other = entries[0].traits.indexOf('m_bird_body') < 0 ? -1 :
      entries.findIndex(function (e) { return e.traits.indexOf('m_fish_tail') >= 0; });
    return [0, other > 0 ? other : 1];
  }
  function pairControls(entries) {
    var pair = initialPair(entries);
    if (entries.length < 3) return '';
    return '<div class="cmp-pair"><p class="caption">左右各选一条对照。分享、打印和导出包含全部 ' + entries.length + ' 条。</p>' +
      ['左列', '右列'].map(function (side, i) {
        return '<label>' + side + '<select class="select" data-pair="' + i + '">' +
          entries.map(function (e, j) {
            return '<option value="' + j + '"' + (pair[i] === j ? ' selected' : '') + '>' + (j + 1) + ' · ' + JR.esc(columnTitle(e)) + '</option>';
          }).join('') + '</select></label>';
      }).join('') + '</div>';
  }

  function profileRowHtml(entries) {
    return '<tr class="cmp-table__profile">' +
      '<th scope="row">名称与摘要</th>' +
      entries.map(function (e) {
        var term = termOf(e);
        var variants = listOf(term.variants);
        return '<td class="cmp-table__profile-cell">' +
          '<p class="cmp-table__name"><span class="serif">' + JR.esc(term.primary || '名称待核') + '</span>' +
          (variants.length ? '<span class="muted"> · 异名 ' + JR.esc(variants.join('、')) + '</span>' : '') +
          (term.original ? '<span class="mono muted"> · ' + JR.esc(term.original) + '</span>' : '') +
          '</p>' +
          '<p class="cmp-table__work meta">' +
          (e.work ? JR.esc(e.work) : '出处待考') +
          (e.creator ? ' · ' + JR.esc(e.creator) : '') +
          (e.eraLabel ? ' · ' + JR.esc(e.eraLabel) : '') +
          '</p>' +
          '<p class="cmp-table__summary">' + (e.summary ? JR.esc(e.summary) : '<span class="muted">暂无摘要。</span>') + '</p>' +
          '</td>';
      }).join('') +
      '</tr>';
  }

  function groupRowHtml(group, entries) {
    var diff = group.rows.some(function (row) { return row.diff; });
    return '<tr class="cmp-table__group" data-diff="' + (diff ? '1' : '0') + '">' +
      '<th scope="rowgroup">' + JR.esc(group.id) + '<span class="cmp-table__group-n mono">' + group.total + '</span></th>' +
      entries.map(function (e, i) {
        return '<td class="cmp-table__cell cmp-table__group-count"><span class="mono">' + group.counts[i] + ' / ' + group.total + '</span></td>';
      }).join('') +
      '</tr>';
  }

  function traitRowHtml(row) {
    return '<tr class="cmp-table__row" data-diff="' + (row.diff ? '1' : '0') + '">' +
      '<th scope="row">' + JR.esc(row.label) + '</th>' +
      row.has.map(function (on) {
        return '<td class="cmp-table__cell ' + (on ? 'is-on' : 'is-off') + '">' +
          '<span class="cmp-mark" aria-hidden="true">' + (on ? '●' : '·') + '</span>' +
          '<span class="sr-only">' + (on ? '已标记' : '未标记') + '</span>' +
          '</td>';
      }).join('') +
      '</tr>';
  }

  function matrixHtml(entries, matrix, compact) {
    var minWidth = 190 + entries.length * 220;
    return '<div class="cmp-matrix-head">' +
      '<p class="caption cmp-matrix-legend">● 已标记　· 未标记</p>' +
      '</div>' +
      '<div class="cmp-scroll" data-cmp-scroll>' +
      '<table class="cmp-table" style="min-width:' + minWidth + 'px">' +
      '<caption class="sr-only">入选条目的形态、能力与叙事特征对照表</caption>' +
      '<colgroup><col style="width:190px">' +
      entries.map(function () { return '<col>'; }).join('') +
      '</colgroup>' +
      '<thead><tr>' +
      '<th scope="col" class="cmp-table__corner">特征</th>' +
      entries.map(function (e) { return columnHeadHtml(e, compact); }).join('') +
      '</tr></thead>' +
      '<tbody>' +
      (compact ? '' : profileRowHtml(entries)) +
      matrix.groups.map(function (group) {
        return groupRowHtml(group, entries) +
          group.rows.map(traitRowHtml).join('');
      }).join('') +
      '</tbody>' +
      '</table>' +
      '</div>' +
      (compact ? '<details class="cmp-abstracts"><summary>查看两条记录的摘要</summary>' +
        entries.map(function (e) {
          return '<h3>' + JR.esc(e.title) + '</h3><p class="caption">' + JR.esc(yearText(e)) + '</p><p>' + JR.esc(e.summary || '暂无摘要') + '</p>';
        }).join('') + '</details>' : '');
  }

  function summaryHtml(entries, matrix) {
    return '<section class="cmp-summary" aria-label="特征对照摘要">' +
      summaryPanel('共同特征', matrix.common, '当前对照的条目都有标记。', '入选条目没有共同编码的特征。') +
      summaryPanel('差异特征', matrix.diff, '当前对照的条目中，只有一部分带有这些标记。', '入选条目在已编码特征上完全一致。') +
      '</section>' +
      '<p class="caption cmp-footnote">点按题名可查看出处与置信度。点按特征可在资料库中查找相关记录。</p>';
  }

  function comparisonHtml(entries, compact) {
    var matrix = buildMatrix(entries);
    return matrixHtml(entries, matrix, compact) + summaryHtml(entries, matrix);
  }
  function comparePageHtml(entries, preview) {
    return '<section class="wrap section section--page cmp-page cmp-page--matrix">' +
      '<div class="cmp-print-only">' + printHeadHtml(entries) + '</div>' +
      pageHeadHtml(entries.length, true) +
      (preview ? '<p class="caption cmp-preview">正在预览这组条目。原选择已保留，调整条目后才会更新。</p>' : '') +
      toolbarHtml(preview) + pairControls(entries) +
      '<div data-comparison>' + comparisonHtml(entries, false) + '</div></section>';
  }

  /* ---------------------------------------------------------------- 页面定义 */
  JR.page('compare', {
    title: '并置比较',

    render: function (params) {
      var p = params || {};
      var entries = resolveEntries(p);
      var edit = p.edit === '1';
      if (!JR.entries.length) {
        return '<section class="wrap section section--page cmp-page">' +
          '<header class="cmp-head"><p class="kicker">比较</p>' +
          '<h1 class="display display--sm">并置比较</h1>' +
          '<p class="lede cmp-head__lede">并置比较用于核对条目之间的特征同异。资料库就绪后即可使用。</p></header>' +
          emptyDataHtml() +
          '</section>';
      }
      if (!edit && entries.length >= 2) return comparePageHtml(entries, entries.map(function (e) { return e.id; }).join(',') !== JR.compare.get().join(','));
      return selectorPageHtml(entries);
    },

    mount: function (root, params) {
      cleanupFns = [];
      var p = params || {};
      var entries = resolveEntries(p);
      var edit = p.edit === '1';
      var compareMode = JR.entries.length > 0 && !edit && entries.length >= 2;

      function on(target, type, fn) {
        if (!target) return;
        target.addEventListener(type, fn);
        cleanupFns.push(function () { target.removeEventListener(type, fn); });
      }

      function copyText(text, okMsg) {
        function fallback() {
          try {
            var ta = global.document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.top = '-1000px';
            ta.style.opacity = '0';
            global.document.body.appendChild(ta);
            ta.select();
            var okFlag = global.document.execCommand && global.document.execCommand('copy');
            global.document.body.removeChild(ta);
            JR.toast(okFlag ? okMsg : '复制失败，请手动复制地址栏链接');
          } catch (err) {
            JR.toast('复制失败，请手动复制地址栏链接');
          }
        }
        if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
          global.navigator.clipboard.writeText(text).then(function () {
            JR.toast(okMsg);
          }, fallback);
        } else {
          fallback();
        }
      }

      if (compareMode) {
        mountCompare(root, entries, on, copyText);
      } else {
        mountSelector(root, entries, on);
      }
    },

    unmount: function () {
      cleanupFns.forEach(function (fn) {
        try { fn(); } catch (err) {}
      });
      cleanupFns = [];
    }
  });

  /* ---------------------------------------------------------------- 比较视图挂载 */
  function mountCompare(root, entries, on, copyText) {
    var idsCsv = entries.map(function (e) { return e.id; }).join(',');
    // 窄屏只重绘当前两列，完整选择仍用于打印、导出和分享。
    var mobile = global.matchMedia('screen and (max-width: 760px)');
    var pair = initialPair(entries);
    var diffInput = root.querySelector('[data-cmp-diff]');
    function draw(compact) {
      var shown = compact ? pair.map(function (idx) { return entries[idx]; }) : entries;
      root.querySelector('[data-comparison]').innerHTML = comparisonHtml(shown, compact);
      root.querySelector('[data-cmp-scroll]').classList.toggle('is-diff-only', diffInput.checked);
    }
    function resize() { draw(mobile.matches); }
    if (mobile.matches) resize();
    on(mobile, 'change', resize);
    on(global, 'beforeprint', function () { draw(false); });
    on(global, 'afterprint', resize);
    on(root, 'change', function (event) {
      var field = event.target;
      if (!field.hasAttribute('data-pair')) return;
      var side = Number(field.dataset.pair);
      var index = Number(field.value);
      if (pair[1 - side] === index) {
        pair[1 - side] = pair[side];
        root.querySelector('[data-pair="' + (1 - side) + '"]').value = pair[1 - side];
      }
      pair[side] = index;
      draw(true);
    });

    function exportCsv() {
      var matrix = buildMatrix(entries);
      var rows = [];
      matrix.groups.forEach(function (group) {
        group.rows.forEach(function (row) {
          rows.push({ group: group.id, label: row.label, has: row.has });
        });
      });
      var columns = [
        { label: '分组', value: function (row) { return row.group; } },
        { label: '特征', value: function (row) { return row.label; } }
      ].concat(entries.map(function (e, i) {
        return {
          label: e.title,
          value: function (row) { return row.has[i] ? '有' : ''; }
        };
      }));
      JR.download('鲛人比较矩阵.csv', JR.toCsv(rows, columns), 'text/csv;charset=utf-8');
      JR.toast('已导出比较矩阵（' + rows.length + ' 行）');
    }

    on(root, 'click', function (e) {
      var target = e.target;
      if (!target || !target.closest) return;

      var editBtn = target.closest('[data-cmp-edit]');
      if (editBtn) {
        JR.go('compare', { ids: idsCsv, edit: '1' });
        return;
      }
      var clearBtn = target.closest('[data-cmp-clear]');
      if (clearBtn) {
        JR.compare.clear();
        JR.toast('已清空比较');
        JR.go('compare');
        return;
      }
      var shareBtn = target.closest('[data-cmp-share]');
      if (shareBtn) {
        var base = String(global.location.href).split('#')[0];
        copyText(base + JR.buildHash('compare', { ids: idsCsv }), '分享链接已复制');
        return;
      }
      var printBtn = target.closest('[data-cmp-print]');
      if (printBtn) {
        if (global.print) global.print();
        return;
      }
      var exportBtn = target.closest('[data-cmp-export]');
      if (exportBtn) {
        exportCsv();
        return;
      }
      var removeBtn = target.closest('[data-cmp-remove]');
      if (removeBtn) {
        var rid = removeBtn.getAttribute('data-cmp-remove');
        var rest = entries.filter(function (e) { return e.id !== rid; }).map(function (e) { return e.id; });
        JR.compare.set(rest);
        JR.toast('已移出比较');
        if (rest.length >= 2) JR.go('compare', { ids: rest.join(',') });
        else JR.go('compare');
        return;
      }
    });

    on(diffInput, 'change', function () {
      root.querySelector('[data-cmp-scroll]').classList.toggle('is-diff-only', diffInput.checked);
    });
  }

  /* ---------------------------------------------------------------- 选择器挂载 */
  function mountSelector(root, initialEntries, on) {
    var sel = initialEntries.map(function (e) { return e.id; });

    function syncChecks() {
      Array.prototype.forEach.call(root.querySelectorAll('[data-cmp-pick]'), function (cb) {
        var id = cb.value;
        var isOn = sel.indexOf(id) >= 0;
        cb.checked = isOn;
        cb.disabled = !isOn && sel.length >= MAX_CMP;
      });
    }

    function renderChosen() {
      root.querySelectorAll('[data-cmp-preset]').forEach(function (button) {
        var preset = PRESETS.find(function (item) { return item.id === button.dataset.cmpPreset; });
        var same = sel.length >= 2 && presetEntries(preset).map(function (e) { return e.id; }).join(',') === sel.join(',');
        if (!button.disabled) button.textContent = same ? '已载入此组' : '载入此组';
        button.classList.toggle('is-current', same);
      });
      var listEl = root.querySelector('[data-cmp-chosen-list]');
      var emptyEl = root.querySelector('[data-cmp-chosen-empty]');
      var chosenEntries = sel.map(JR.byId).filter(Boolean);
      if (listEl) listEl.innerHTML = chosenListHtml(chosenEntries);
      if (emptyEl) emptyEl.hidden = chosenEntries.length > 0;
      Array.prototype.forEach.call(root.querySelectorAll('[data-cmp-chosen-n], [data-cmp-chosen-count]'), function (el) {
        el.textContent = String(sel.length);
      });
      root.querySelectorAll('[data-cmp-start]').forEach(function (btn) { btn.disabled = sel.length < 2; });
    }

    function persist() {
      JR.compare.set(sel);
      JR.replaceQuery({ ids: sel.join(','), edit: '1', preset: '', traits: '' }, 'compare');
    }

    function syncSelection() {
      syncChecks();
      renderChosen();
      persist();
    }

    function loadPreset(presetId) {
      var preset = null;
      PRESETS.some(function (p) { if (p.id === presetId) { preset = p; return true; } return false; });
      if (!preset) return;
      var picked = presetEntries(preset);
      if (picked.length < 2) {
        JR.toast('该比较组可用条目不足 2 条');
        return;
      }
      sel = picked.map(function (e) { return e.id; });
      syncSelection();
      JR.toast('已载入「' + preset.label + '」' + sel.length + ' 条');
    }

    on(root, 'click', function (e) {
      var target = e.target;
      if (!target || !target.closest) return;

      if (target.closest('[data-show-chosen]')) {
        var chosen = root.querySelector('.cmp-chosen');
        chosen.focus({ preventScroll: true });
        chosen.scrollIntoView({ block: 'center' });
        return;
      }
      var presetBtn = target.closest('[data-cmp-preset]');
      if (presetBtn) {
        loadPreset(presetBtn.getAttribute('data-cmp-preset'));
        return;
      }
      var unpick = target.closest('[data-cmp-unpick]');
      if (unpick) {
        var uid = unpick.getAttribute('data-cmp-unpick');
        sel = sel.filter(function (id) { return id !== uid; });
        syncSelection();
        return;
      }
      var startBtn = target.closest('[data-cmp-start]');
      if (startBtn) {
        if (sel.length < 2) {
          JR.toast('至少选择 2 条条目才能开始比较');
          return;
        }
        JR.compare.set(sel);
        JR.go('compare', { ids: sel.join(',') });
        return;
      }
      var clearBtn = target.closest('[data-cmp-clear-sel]');
      if (clearBtn) {
        sel = [];
        syncSelection();
        JR.toast('已清空选择');
        return;
      }
    });

    on(root, 'change', function (e) {
      var input = e.target;
      if (!input || input.getAttribute('data-cmp-pick') === null) return;
      var id = input.value;
      if (input.checked) {
        if (sel.length >= MAX_CMP) {
          input.checked = false;
          JR.toast('最多同时比较 ' + MAX_CMP + ' 条');
          return;
        }
        if (sel.indexOf(id) < 0) sel.push(id);
      } else {
        sel = sel.filter(function (x) { return x !== id; });
      }
      syncSelection();
    });

    var qInput = root.querySelector('[data-cmp-q]');
    if (qInput) {
      on(qInput, 'input', function () {
        var q = String(qInput.value || '').trim().toLowerCase();
        var groups = root.querySelectorAll('[data-cmp-group]');
        var total = 0;
        Array.prototype.forEach.call(groups, function (group) {
          var rows = group.querySelectorAll('[data-cmp-pick-row]');
          var shown = 0;
          Array.prototype.forEach.call(rows, function (row) {
            var hit = !q || String(row.getAttribute('data-search') || '').indexOf(q) >= 0;
            row.hidden = !hit;
            if (hit) shown += 1;
          });
          group.hidden = shown === 0;
          total += shown;
        });
        var nores = root.querySelector('[data-cmp-noresult]');
        if (nores) nores.hidden = total > 0;
      });
    }

    syncChecks();
    renderChosen();
  }
})(window);
