/* ==========================================================================
   浏览器交互冒烟测试（供 tools/browser-test.html 使用，仅测试用，不进入站点）
   结果写入 #bt-out 的 BT_RESULT_BEGIN/END 之间，供 Chrome --dump-dom 解析。
   ========================================================================== */
(function () {
  'use strict';

  var results = [];
  var failures = 0;

  function check(name, cond, detail) {
    results.push({ name: name, ok: !!cond, detail: detail || '' });
    if (!cond) failures += 1;
  }
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function text(el) { return el ? (el.textContent || '').trim() : ''; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function overflowReport() {
    var offenders = [];
    var nodes = document.querySelectorAll('#view *');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > window.innerWidth + 2) {
        var cls = typeof el.className === 'string' ? el.className.split(' ')[0] : '';
        offenders.push(el.tagName.toLowerCase() + (cls ? '.' + cls : '') + '@' + Math.round(r.right));
      }
    }
    return offenders.slice(0, 8).join(', ');
  }

  function pageState(label) {
    var view = q('#view');
    check(label + '：无渲染错误框', !!view && !view.querySelector('.errorbox'));
    var h1 = q('h1', view);
    check(label + '：有且仅有一个标题', qa('h1', view).length === 1 && !!text(h1), text(h1));
    var overflow = document.documentElement.scrollWidth - window.innerWidth;
    var diag = '';
    var scrollBox = q('.cmp-scroll', view);
    if (overflow > 2 && scrollBox) {
      var sr = scrollBox.getBoundingClientRect();
      var wr = q('.cmp-page', view).getBoundingClientRect();
      diag = ' cmp-scroll.width=' + Math.round(sr.width) + ' cmp-page.width=' + Math.round(wr.width) +
        ' overflowX=' + getComputedStyle(scrollBox).overflowX + ' clientW=' + scrollBox.clientWidth;
    }
    check(label + '：无横向溢出', overflow <= 2, 'overflow=' + overflow + 'px;' + diag + ' ' + overflowReport());
    check(label + '：页面有内容', (view.innerHTML || '').length > 800, String((view.innerHTML || '').length));
    return view;
  }

  async function run() {
    await wait(260); // 等待 app.js 初始化完成
    var JR = window.JR;
    var ids = JR.entries.map(function (e) { return e.id; });
    check('数据已装载', ids.length >= 60, 'entries=' + ids.length);

    /* ---------------- 首页 ---------------- */
    location.hash = '#/';
    await wait(240);
    var view = pageState('首页');
    var cta = q('.hero__cta .btn', view);
    check('首页：存在主按钮', !!cta);
    if (window.innerWidth >= 1024) {
      check('首页：主按钮在首屏内', !!cta && cta.getBoundingClientRect().bottom <= window.innerHeight + 1,
        cta ? Math.round(cta.getBoundingClientRect().bottom) + 'px / viewport ' + window.innerHeight + 'px' : 'no cta');
    }
    if (window.innerWidth >= 1024) {
      var tops = {};
      qa('.site-nav a').forEach(function (a) { tops[Math.round(a.getBoundingClientRect().top)] = 1; });
      check('导航：桌面端单行显示', Object.keys(tops).length <= 1, 'tops=' + Object.keys(tops).join(','));
    }
    check('首页：有精选条目链接', qa('a[href^="#/entry/"]', view).length >= 4, 'links=' + qa('a[href^="#/entry/"]', view).length);
    var heroArt = q('.hero__art', view);
    var heroLoaded = heroArt && await heroArt.decode().then(function () { return heroArt.naturalWidth > 0; }, function () { return false; });
    check('首页：鲛人插画加载成功', heroLoaded, heroArt ? heroArt.currentSrc : '无插画');
    check('首页：三个名称入口均按专题检索', qa('.plate__link[href^="#/db?topic="]', view).length === 3);
    check('首页：图注随图放置，书名无重复符号', text(q('.plate__figure figcaption', view)).indexOf('非出土实物') >= 0 &&
      !/《《|》》/.test(text(view)));
    var homeSearch = q('.hero__cta', view);
    var homeInput = q('#home-q', view);
    check('首页：有独立检索入口', !!(homeSearch && homeInput));
    if (homeSearch && homeInput) {
      homeInput.value = '鲛人';
      homeSearch.requestSubmit();
      await wait(260);
      var dbInputFromHome = q('#db-q', view);
      check('首页：检索词传到资料库', !!dbInputFromHome && dbInputFromHome.value === '鲛人' && location.hash.indexOf('#/db?q=') === 0, location.hash);
    }

    var seventh = qa('.db-row__title', view)[6];
    seventh.scrollIntoView({ block: 'center', behavior: 'instant' });
    var savedY = scrollY;
    seventh.click();
    await wait(180);
    check('条目：从检索结果进入时可按原路返回', text(q('[data-return-db]', view)) === '返回检索结果');
    q('[data-return-db]', view).click();
    await wait(220);
    check('资料库：恢复检索与位置', JR.getQuery().q === '鲛人' && Math.abs(scrollY - savedY) < 3,
      location.hash + ' ' + scrollY + '/' + savedY);
    location.hash = '#/db?topic=mermaid';
    await wait(180);
    check('资料库：美人鱼专题覆盖原作、译本和华语电影',
      ['gl-andersen-little-mermaid-1837', 'cn-andersen-haide-nver', 'cn-meirenyu-2016'].every(function (id) {
        return q('.db-row[data-id="' + id + '"]', view);
      }));
    location.hash = '#/db?topic=tail-only';
    await wait(180);
    var exceptions = JR.entries.filter(function (e) {
      return e.traits.includes('m_fish_tail') && !e.traits.includes('m_human_upper');
    });
    check('资料库：鱼尾例外与编码一致', exceptions.length === qa('.db-row', view).length &&
      exceptions.every(function (e) { return q('.db-row[data-id="' + e.id + '"]', view); }));
    q('[data-topic-clear]', view).click();
    check('资料库：可单独移除专题', !JR.getQuery().topic && qa('.db-row', view).length === ids.length);

    /* ---------------- 资料库 ---------------- */
    location.hash = '#/db';
    await wait(260);
    view = pageState('资料库');
    var total = JR.entries.length;
    var countText = text(q('[data-db-count]', view));
    check('资料库：计数显示全部条目', countText.indexOf(String(total)) >= 0, countText);
    var searchBar = q('.db-searchrow [data-db-q]', view);
    check('资料库：顶部为横向搜索框', !!searchBar && searchBar.getBoundingClientRect().width > 240,
      searchBar ? 'width=' + Math.round(searchBar.getBoundingClientRect().width) : 'no search');
    check('资料库：不再显示大段页头介绍', !q('.db-head, .db-head__lede', view));
    var filterRows = qa('.db-filter-row', view);
    check('资料库：筛选条件为横向条带', filterRows.length >= 6, 'rows=' + filterRows.length);
    check('资料库：筛选带位于搜索框下方', !!(searchBar && filterRows[0]) &&
      searchBar.getBoundingClientRect().bottom <= filterRows[0].getBoundingClientRect().top + 2,
      searchBar && filterRows[0] ? 'searchBottom=' + Math.round(searchBar.getBoundingClientRect().bottom) + ' filterTop=' + Math.round(filterRows[0].getBoundingClientRect().top) : 'missing');
    check('资料库：结果行数量与计数一致', qa('.db-row', view).length === total, 'rows=' + qa('.db-row', view).length + ' / ' + total);
    var chip = q('[data-facet="kind"][data-value="ancient"]', view);
    check('资料库：存在类型筛选片', !!chip);
    if (chip) {
      chip.click();
      await wait(280);
      check('资料库：类型筛选写入 URL', location.hash.indexOf('kind=ancient') >= 0, location.hash);
      var rows = qa('.db-row', view).length;
      check('资料库：筛选后结果减少', rows > 0 && rows < total, 'rows=' + rows + ' / ' + total);
      check('资料库：筛选后计数为 aria-live 文本', text(q('[data-db-count]', view)).indexOf('结果') >= 0, text(q('[data-db-count]', view)));
      var reset = q('[data-db-reset]', view);
      check('资料库：存在清除筛选按钮', !!reset);
      if (reset) { reset.click(); await wait(280); }
      check('资料库：清除后恢复全部', text(q('[data-db-count]', view)).indexOf(String(total)) >= 0, text(q('[data-db-count]', view)));
    }
    var input = q('[data-db-q]', view);
    check('资料库：存在关键词输入', !!input);
    if (input) {
      input.value = '鲛人';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(560);
      check('资料库：关键词检索写入 URL', location.hash.indexOf('q=') >= 0, location.hash);
      check('资料库：关键词检索有结果', qa('.db-row', view).length > 0, 'rows=' + qa('.db-row', view).length);
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(480);
    }
    try { localStorage.removeItem('jr-compare-v1'); } catch (err) {}
    var cmpToggle = q('[data-compare-toggle]', view);
    check('资料库：存在加入比较按钮', !!cmpToggle);
    if (cmpToggle) {
      cmpToggle.click();
      await wait(220);
      var saved = [];
      try { saved = JSON.parse(localStorage.getItem('jr-compare-v1') || '[]'); } catch (err) {}
      check('资料库：加入比较写入存储', saved.length === 1, JSON.stringify(saved));
      var clear = q('[data-cmp-clear]', view);
      if (clear) { clear.click(); await wait(180); }
      var after = [];
      try { after = JSON.parse(localStorage.getItem('jr-compare-v1') || '[]'); } catch (err) {}
      check('资料库：可清空比较选择', after.length === 0, JSON.stringify(after));
    }
    var drawerBtn = q('[data-db-open]', view);
    if (drawerBtn && drawerBtn.offsetParent !== null) {
      check('资料库：旧版左侧筛选抽屉不应出现', false, '仍存在 data-db-open 抽屉按钮');
    }
    if (window.innerWidth <= 760) {
      var chipRows = qa('.db-filter-row__chips', view);
      var scrollable = chipRows.some(function (el) { return el.scrollWidth > el.clientWidth + 2; });
      check('资料库：窄屏筛选条带可横向滑动', scrollable, 'rows=' + chipRows.length + ' scrollable=' + scrollable);
    }

    /* ---------------- 条目详情 ---------------- */
    if (ids.length) {
      location.hash = '#/entry/' + ids[0];
      await wait(260);
      view = pageState('条目详情');
      check('条目详情：显示来源与编码', view.innerHTML.indexOf('出处') >= 0 && view.innerHTML.indexOf('编码') >= 0);
      check('条目详情：存在复制引文按钮', !!q('[data-entry-copy]', view));
      var toggle = q('[data-compare-toggle]', view);
      if (toggle) {
        try { localStorage.removeItem('jr-compare-v1'); } catch (err) {}
        toggle.click();
        await wait(180);
        var chosen = [];
        try { chosen = JSON.parse(localStorage.getItem('jr-compare-v1') || '[]'); } catch (err) {}
        check('条目详情：加入比较可用', chosen.length === 1, JSON.stringify(chosen));
        try { localStorage.removeItem('jr-compare-v1'); } catch (err) {}
      }
    }

    location.hash = '#/entry/cn-soushenji-jiaoren';
    await wait(180);
    check('条目：搜神记配泣珠意象而非鱼尾图', !!q('.entry-plate svg', view) &&
      text(q('.entry-plate', view)).includes('未描写鱼尾') && !q('.entry-plate img', view));

    /* ---------------- 并置比较 ---------------- */
    location.hash = '#/compare';
    await wait(180);
    q('[data-cmp-preset="pearl-weave"]', view).click();
    var chosenIds = JR.compare.get().join(',');
    check('并置比较：载入后所有计数同步', JR.compare.get().length === 4 &&
      qa('[data-cmp-chosen-n], [data-cmp-chosen-count]', view).every(function (el) { return text(el) === '4'; }));
    if (innerWidth <= 959) {
      var start = q('.cmp-bottom [data-cmp-start]', view);
      check('并置比较：窄屏按钮常驻可用', !start.disabled && start.offsetWidth && start.getBoundingClientRect().bottom <= innerHeight);
    }
    location.hash = '#/compare?preset=siren-shift';
    await wait(180);
    var sirens = qa('.cmp-table__title', view).map(function (link) { return JR.byId(link.hash.split('/').pop()); });
    check('并置比较：塞壬预览保留先前选择', chosenIds === JR.compare.get().join(',') &&
      ['m_bird_body', 'm_fish_tail'].every(function (trait) { return sirens.some(function (e) { return e.traits.includes(trait); }); }));
    JR.compare.clear();
    if (ids.length >= 3) {
      location.hash = '#/compare?ids=' + ids.slice(0, 3).join(',');
      await wait(300);
      view = pageState('并置比较');
      check('并置比较：存在比较矩阵', !!q('.cmp-table', view));
      if (window.innerWidth <= 760) {
        var table = q('.cmp-scroll', view);
        check('并置比较：窄屏不必横滑即可读完两列', qa('.cmp-table__col', view).length === 2 &&
          table.scrollWidth <= table.clientWidth + 1 && q('.cmp-abstracts', view));
        var choose = q('[data-pair="1"]', view);
        choose.value = '2';
        choose.dispatchEvent(new Event('change', { bubbles: true }));
        check('并置比较：右列可切换', qa('.cmp-table__title', view)[1].hash.endsWith(ids[2]));
      }
      var diff = q('[data-cmp-diff]', view);
      check('并置比较：存在仅显示差异开关', !!diff);
      if (diff) {
        var before = diff.checked;
        diff.click();
        await wait(180);
        var scrollBox = q('.cmp-scroll', view);
        check('并置比较：差异开关可切换',
          diff.checked !== before && !!scrollBox && scrollBox.classList.contains('is-diff-only'),
          'checked=' + diff.checked + ' diffClass=' + (scrollBox ? scrollBox.classList.contains('is-diff-only') : 'no-scroll'));
      }
    }

    /* ---------------- 时间轴 ---------------- */
    location.hash = '#/timeline';
    await wait(300);
    view = pageState('时间轴');
    var story = q('[data-tl-story]', view);
    check('时间轴：默认显示四段图文编年', !!story && qa('.tl-chapter', story).length === 4);
    check('时间轴：图文编年包含全部条目入口', !!story && qa('a[href^="#/entry/"]', story).length === JR.entries.length);
    check('时间轴：原文和示意图同时可读', !!(q('.tl-record__excerpt', view) && q('.tl-record__art img', view)));
    var chapterJump = q('[data-tl-jump="medieval"]', view);
    if (chapterJump) {
      chapterJump.click();
      check('时间轴：时期入口定位并聚焦标题', document.activeElement.id === 'tl-chapter-medieval');
    }
    var tearTopic = q('[data-tl-topic="b_tears_pearl"]', view);
    if (tearTopic) {
      tearTopic.click();
      var tearLinks = qa('.tl-record h3 a', view);
      var tearEntries = JR.entries.filter(function (entry) { return entry.traits.indexOf('b_tears_pearl') >= 0; });
      check('时间轴：泣珠线索覆盖所有匹配条目', tearLinks.length === tearEntries.length &&
        tearEntries.every(function (entry) { return tearLinks.some(function (link) { return link.getAttribute('href') === '#/entry/' + JR.param(entry.id); }); }));
      check('时间轴：线索筛选写入 URL', location.hash.indexOf('topic=b_tears_pearl') >= 0, location.hash);
      q('[data-tl-topic=""]', view).click();
    }
    var chartBtn = q('[data-tl-view="chart"]', view);
    if (chartBtn) chartBtn.click();
    var marks = qa('.tl-mark', view).length;
    check('时间轴：可切换等比例时序图', !!chartBtn && chartBtn.getAttribute('aria-pressed') === 'true' && marks >= 30, 'marks=' + marks);
    var modern = q('[data-tl-scale="modern"]', view);
    check('时间轴：存在尺度切换', !!modern);
    if (modern) {
      modern.click();
      await wait(280);
      check('时间轴：尺度切换写入 URL', location.hash.indexOf('scale=modern') >= 0, location.hash);
      var modernMarks = qa('.tl-mark', view).length;
      check('时间轴：近现代标记数减少', modernMarks > 0 && modernMarks < marks, 'modern=' + modernMarks + ' / all=' + marks);
    }
    location.hash = '#/timeline?focus=' + ids[0];
    await wait(260);
    var focusedMark = q('.tl-mark.is-focus', view);
    check('时间轴：条目深链接仍定位到时序图', !!focusedMark && focusedMark.getAttribute('data-entry-id') === ids[0]);
    var listBtn = q('[data-tl-view="list"]', view);
    if (listBtn) {
      listBtn.click();
      await wait(240);
      var listHost = q('[data-tl-list]', view);
      check('时间轴：列表视图可切换',
        listBtn.getAttribute('aria-pressed') === 'true' && !!listHost && !listHost.hidden,
        'pressed=' + listBtn.getAttribute('aria-pressed') + ' hidden=' + (listHost ? listHost.hidden : 'no-host'));
    }

    /* ---------------- 名称谱系 ---------------- */
    location.hash = '#/terms';
    await wait(300);
    view = pageState('名称谱系');
    if (innerWidth <= 760) {
      var graph = q('.term-scroll', view);
      check('名称谱系：纵向显示全部节点', graph.scrollWidth <= graph.clientWidth + 1 && qa('[data-term-id]', view).length === 13);
      q('[data-term-mode]', view).click();
      check('名称谱系：仍可切换原图', graph.scrollWidth > graph.clientWidth);
      q('[data-term-mode]', view).click();
    }
    var nodes = qa('[data-term-id]', view);
    check('名称谱系：名称节点数量', nodes.length >= 8, 'nodes=' + nodes.length);
    if (nodes.length) {
      nodes[0].click();
      await wait(280);
      check('名称谱系：节点筛选写入 URL', location.hash.indexOf('term=') >= 0, location.hash);
      check('名称谱系：节点筛选渲染条目区', !!q('[data-term-entries]', view));
    }

    /* ---------------- 研究说明 ---------------- */
    location.hash = '#/about';
    await wait(260);
    view = pageState('研究说明');
    check('研究说明：含参考书目与编码手册', view.innerHTML.indexOf('参考书目') >= 0 && view.innerHTML.indexOf('编码手册') >= 0);
    check('研究说明：书目条数 >= 20', qa('.bib-item', view).length >= 20, 'bib=' + qa('.bib-item', view).length);

    var chapters = qa('.about-nav a', view).map(function (a) { return a.dataset.section; });
    check('研究说明：目录完整', chapters.length === 8);
    for (var key of chapters) {
      q('[data-section="' + key + '"]', view).click();
      await wait(140);
      var section = q('#about-' + key, view);
      var top = section && section.getBoundingClientRect().top;
      check('研究说明：导航到 ' + key, section && JR.getQuery().section === key &&
        top >= q('.site-header').offsetHeight - 1 && top < innerHeight, location.hash + ' top=' + top);
    }

    check('无未捕获脚本错误', window.__errors.length === 0, window.__errors.join(' | ').slice(0, 300));

    var out = {
      failures: failures,
      results: results,
      errors: window.__errors,
      entries: JR.entries.length,
      viewport: [window.innerWidth, window.innerHeight],
      hash: location.hash,
      title: document.title
    };
    q('#bt-out').textContent = 'BT_RESULT_BEGIN' + JSON.stringify(out) + 'BT_RESULT_END';
    document.title = 'BT:' + failures;
  }

  window.addEventListener('load', function () {
    setTimeout(function () {
      run().catch(function (err) {
        var out = { failures: 999, fatal: String((err && err.stack) || err), results: results, errors: window.__errors };
        var pre = document.getElementById('bt-out');
        if (pre) pre.textContent = 'BT_RESULT_BEGIN' + JSON.stringify(out) + 'BT_RESULT_END';
        document.title = 'BT:999';
      });
    }, 260);
  });
})();
