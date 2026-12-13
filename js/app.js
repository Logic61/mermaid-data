/* ==========================================================================
   鲛人研究数据库 · 应用外壳（路由 / 导航 / 全局状态）
   依赖：js/core.js，各页面脚本已在 index.html 中优先加载并完成 JR.page 注册。
   ========================================================================== */
(function (global) {
  'use strict';

  var JR = global.JR;
  var doc = global.document;

  var ROUTES = [
    { re: /^$/, id: 'home' },
    { re: /^db$/, id: 'db' },
    { re: /^entry\/([^/]+)$/, id: 'entry', args: ['id'] },
    { re: /^compare$/, id: 'compare' },
    { re: /^timeline$/, id: 'timeline' },
    { re: /^terms$/, id: 'terms' },
    { re: /^about$/, id: 'about' }
  ];

  var NOT_FOUND = {
    title: '页面不存在',
    render: function () {
      return '<section class="wrap section section--page">' +
        '<p class="kicker">404</p>' +
        '<h1 class="display">这一页不在档案里</h1>' +
        '<p class="lede">地址可能有误，或该页面已经迁移。可以回到资料库重新检索。</p>' +
        '<p class="mt-6"><a class="btn btn--solid" href="#/db">进入资料库' + JR.icon('arrow') + '</a> ' +
        '<a class="btn btn--ghost" href="#/">回到首页</a></p>' +
        '</section>';
    }
  };

  function matchRoute(path) {
    for (var i = 0; i < ROUTES.length; i++) {
      var m = ROUTES[i].re.exec(path);
      if (m) {
        var params = {};
        (ROUTES[i].args || []).forEach(function (key, idx) { params[key] = decodeURIComponent(m[idx + 1] || ''); });
        return { id: ROUTES[i].id, args: params };
      }
    }
    return { id: '__404', args: {} };
  }

  function updateNav(routeId) {
    var active = routeId === 'entry' ? 'db' : routeId;
    document.querySelectorAll('[data-nav]').forEach(function (link) {
      var isOn = link.getAttribute('data-nav') === active;
      link.classList.toggle('is-active', isOn);
      if (isOn) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function updateCompareCount() {
    var count = JR.compare.get().length;
    document.querySelectorAll('[data-compare-count]').forEach(function (el) {
      el.textContent = String(count);
      el.hidden = count === 0;
    });
    document.querySelectorAll('[data-compare-link]').forEach(function (el) {
      el.setAttribute('aria-label', '并置比较' + (count ? '，已选 ' + count + ' 条' : ''));
    });
  }

  function setTitle(title) {
    document.title = (title ? title + ' · ' : '') + '从鲛人到美人鱼 · 跨文化形象研究数据库';
  }

  function renderError(err) {
    var view = doc.getElementById('view');
    view.innerHTML = '<section class="wrap section section--page errorbox">' +
      '<p class="kicker">渲染错误</p>' +
      '<h1 class="display display--sm">页面未能完成渲染</h1>' +
      '<p class="lede">可以刷新页面，或回到 <a class="link" href="#/db">资料库</a>。技术细节见浏览器控制台。</p>' +
      '<pre class="errorbox__pre">' + JR.esc(err && (err.stack || err.message) || String(err)) + '</pre>' +
      '</section>';
  }

  // 逐条历史记录保存阅读位置，避免同一个查询在不同标签页或不同访问中串位。
  var pendingReturn = null;
  function saveState(fields) {
    try { history.replaceState(Object.assign({}, history.state, fields), ''); }
    catch (err) { /* 本地文件在禁用历史 API 时仍可用普通链接浏览 */ }
  }
  function rememberLink(event) {
    var a = event.target.closest('a[href^="#/"]');
    if (!a || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.altKey || a.target) return;
    if (a.hash === location.hash) {
      event.preventDefault();
      var section = doc.getElementById('about-' + a.dataset.section);
      if (section) section.scrollIntoView({ block: 'start' });
      else JR.scrollTop();
      var header = doc.querySelector('.site-header');
      if (header) header.classList.remove('nav-open');
      var toggle = doc.querySelector('[data-nav-toggle]');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
      return;
    }
    var state = history.state || {};
    if (a.hasAttribute('data-return-db') && state.fromDb) {
      event.preventDefault();
      history.go(-state.fromDb.steps);
      return;
    }
    var filters = doc.querySelector('.db-code-filters');
    var allFilters = doc.querySelector('.db-filters.is-expanded');
    saveState({ y: global.scrollY, expanded: filters && filters.open, allFilters: !!allFilters });
    pendingReturn = null;
    if (a.hash.indexOf('#/entry/') === 0) {
      var path = JR.parseHash().path;
      var from = path === 'db' ? { hash: location.hash, steps: 0 } : state.fromDb;
      if (from) pendingReturn = { to: a.hash, hash: from.hash, steps: from.steps + 1 };
    }
  }

  var lastRouteKey = null;

  function route() {
    var toast = doc.querySelector('.toast');
    if (toast) toast.classList.remove('is-visible');
    var parsed = JR.parseHash(global.location.hash);
    if (/^about-[a-z]+$/.test(parsed.path)) {
      parsed.params.section = parsed.path.slice(6);
      parsed.path = 'about';
    }
    var hit = matchRoute(parsed.path);
    if (pendingReturn && pendingReturn.to === location.hash) saveState({ fromDb: pendingReturn });
    pendingReturn = null;
    var saved = history.state || {};
    var page = hit.id === '__404' ? NOT_FOUND : JR.pages[hit.id];
    var view = doc.getElementById('view');

    if (!page) {
      page = {
        title: '尚未加载',
        render: function () {
          return '<section class="wrap section section--page">' +
            '<p class="kicker">页面未注册</p>' +
            '<h1 class="display display--sm">「' + JR.esc(hit.id) + '」页面脚本没有加载</h1>' +
            '<p class="lede">请检查 index.html 中的脚本引用，或回到首页。</p>' +
            '<p><a class="btn btn--ghost" href="#/">回到首页</a></p></section>';
        }
      };
    }

    /* 清理上一页 */
    if (JR.currentPage && typeof JR.currentPage.unmount === 'function') {
      try { JR.currentPage.unmount(); } catch (err) { if (global.console) console.warn(err); }
    }
    JR.currentPage = page;

    try {
      var html = page.render(parsed.params, hit.args || {});
      view.innerHTML = html;
      if (typeof page.mount === 'function') page.mount(view, parsed.params, hit.args || {});
    } catch (err) {
      if (global.console) console.error('[JR] 页面渲染失败：', hit.id, err);
      renderError(err);
    }

    var back = view.querySelector('[data-return-db]');
    if (back && saved.fromDb) {
      back.href = saved.fromDb.hash;
      back.textContent = '返回检索结果';
    }
    var entry = hit.id === 'entry' && JR.byId(hit.args.id);
    setTitle(entry ? entry.title : page.title);
    updateNav(hit.id);
    updateCompareCount();

    var routeKey = hit.id + '|' + JSON.stringify(hit.args) + '|' + JSON.stringify(parsed.params);
    var chapter = hit.id === 'about' && parsed.params.section &&
      doc.getElementById('about-' + parsed.params.section);
    if (typeof saved.y === 'number') {
      var filters = view.querySelector('.db-code-filters');
      if (filters && typeof saved.expanded === 'boolean') filters.open = saved.expanded;
      var expand = view.querySelector('[data-db-expand]');
      if (saved.allFilters && expand) expand.click();
      global.scrollTo({ top: saved.y, behavior: 'instant' });
    } else if (chapter) {
      chapter.tabIndex = -1;
      chapter.focus({ preventScroll: true });
      chapter.scrollIntoView({ block: 'start', behavior: 'instant' });
    } else if (lastRouteKey !== null && lastRouteKey !== routeKey) JR.scrollTop();
    lastRouteKey = routeKey;

    /* 关闭移动端导航 */
    var header = doc.querySelector('.site-header');
    if (header) header.classList.remove('nav-open');
    var toggle = doc.querySelector('[data-nav-toggle]');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  }

  function init() {
    if (!JR.entries.length) {
      if (global.console) console.warn('[JR] 没有装入任何条目，请检查 data/entries-*.js 是否加载。');
    }

    var skip = doc.querySelector('.skip-link');
    var view = doc.getElementById('view');
    if (skip && view) {
      skip.addEventListener('click', function (e) {
        e.preventDefault();
        view.focus({ preventScroll: true });
        view.scrollIntoView();
      });
    }

    /* 导航开关 */
    var toggle = doc.querySelector('[data-nav-toggle]');
    var header = doc.querySelector('.site-header');
    if (toggle && header) {
      toggle.addEventListener('click', function () {
        var open = header.classList.toggle('nav-open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      doc.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && header.classList.contains('nav-open')) {
          header.classList.remove('nav-open');
          toggle.setAttribute('aria-expanded', 'false');
          toggle.focus();
        }
      });
    }

    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    doc.addEventListener('click', rememberLink);
    global.addEventListener('hashchange', route);
    global.addEventListener('jr:compare', updateCompareCount);
    /* 跨标签页同步比较选择 */
    global.addEventListener('storage', function (e) {
      if (e.key === 'jr-compare-v1') updateCompareCount();
    });

    if (!global.location.hash) {
      try { history.replaceState(null, '', '#/'); }
      catch (err) { /* file:// 环境下忽略，路由仍按空 hash 处理 */ }
    }
    updateCompareCount();
    route();
  }

  JR.installEntries(global.JR_DATA && global.JR_DATA.entries || []);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
