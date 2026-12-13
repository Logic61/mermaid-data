/* ==========================================================================
   首页
   版块：开篇 / 研究线索 / 收录与引用 / 条目选读
   ========================================================================== */
(function () {
  'use strict';

  var JR = window.JR;
  function countConfidence(id) {
    return JR.entries.filter(function (e) { return e.confidence === id; }).length;
  }

  /* ------------------------------------------------------------ 世纪分布图 */
  function histogram() {
    var years = JR.entries.map(function (e) { return e.year; }).filter(function (y) { return typeof y === 'number'; });
    if (years.length < 2) return '';
    var centuries = years.map(function (y) { return Math.floor((y > 0 ? y - 1 : y) / 100); });
    var min = Math.min.apply(null, centuries);
    var max = Math.max.apply(null, centuries);
    var bins = Array.from({ length: max - min + 1 }, function (_, i) { return { century: min + i, count: 0 }; });
    centuries.forEach(function (c) { bins[c - min].count++; });
    var maxCount = Math.max.apply(null, bins.map(function (b) { return b.count; }));
    var W = 720, H = 160;
    var bw = W / bins.length;
    var bars = bins.map(function (b, i) {
      if (!b.count) return '';
      var h = b.count / maxCount * H;
      return '<rect x="' + (i * bw + bw * 0.15).toFixed(2) + '" y="' + (H - h).toFixed(2) +
        '" width="' + (bw * 0.7).toFixed(2) + '" height="' + h.toFixed(2) + '">' +
        '<title>' + binLabel(b.century) + '：' + b.count + ' 条</title></rect>';
    }).join('');
    var ticks = JR.unique([min, Math.round(min + (max - min) / 3), Math.round(max - (max - min) / 3), max]);
    return '<div class="hist"><div class="hist__scale" aria-hidden="true"><span>' + maxCount + '</span><span>0</span></div>' +
      '<svg class="hist__plot" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="条目按世纪分布：共 ' + years.length + ' 条，自' +
      binLabel(min) + '至' + binLabel(max) + '，单个世纪最多 ' + maxCount + ' 条。">' + bars + '</svg>' +
      '<div class="hist__axis" aria-hidden="true">' + ticks.map(function (c) {
        var position = (c - min + 0.5) / bins.length * 100;
        return '<span style="--tick-position:' + position.toFixed(2) + '%">' + binLabel(c) + '</span>';
      }).join('') + '</div></div>';
  }

  function binLabel(century) {
    return century < 0 ? '前 ' + Math.abs(century) + ' 世纪' : (century + 1) + ' 世纪';
  }

  // 三组线索都把问题、依据与可复查的入口放在同一处。
  function lineages() {
    var tears = JR.entriesWithTrait('b_tears_pearl');
    var tails = JR.entriesWithTrait('m_fish_tail');
    var exceptions = tails.filter(function (e) { return JR.inTopic(e, 'tail-only'); });
    var source = JR.byId('cn-soushenji-jiaoren');
    var quote = source ? '<figure class="plate__quote"><blockquote>' + JR.esc(source.excerpt) +
      '</blockquote><figcaption><a href="#/entry/' + JR.param(source.id) + '">读《搜神记》卷十二' +
      JR.icon('arrow') + '</a></figcaption></figure>' : '';
    return [
      {
        topic: 'jiaoren', question: '鲛人一定有鱼尾吗？', art: quote,
        body: '「水居如鱼」写的是鲛人如何生活。干宝还写了织绩和泣珠，却没有提到鱼尾。后来，泪珠又出现在诗歌与影视里。',
        links: [['沿时间轴读泣珠故事', '#/timeline?topic=b_tears_pearl'],
          ['查看泣珠条目（' + tears.length + '）', '#/db?traits=b_tears_pearl']]
      },
      {
        topic: 'siren', question: '塞壬的翅膀去了哪里？', figure: 'siren-bird',
        body: '古希腊陶绘中的塞壬长着鸟翼。翻到中世纪的抄本，同一个名字之下已经出现了鱼尾。把陶绘、文字和插图放在一起，看看变化发生在哪里。',
        links: [['对照鸟身与鱼尾塞壬', '#/compare?preset=siren-shift']]
      },
      {
        topic: 'mermaid', question: '有了鱼尾，就有人的上身吗？', figure: 'mermaid',
        body: '本站有 ' + tails.length + ' 条记录标了鱼尾，其中 ' + (tails.length - exceptions.length) +
          ' 条也标了人形上半身。鱼尾狮有一颗狮头。八百比丘尼的传说讲的却是吃人鱼肉得长生。没有标记人的上身，原因也可能不同。',
        links: [['看其余 ' + exceptions.length + ' 条记录', '#/db?topic=tail-only'],
          ['查看两项都有的记录', '#/db?traits=m_fish_tail,m_human_upper']]
      }
    ];
  }

  function featured() {
    return ['gl-homer-odyssey-sirens', 'cn-shanhaijing-lingyu', 'cn-jinse',
      'gl-andersen-little-mermaid-1837', 'cn-meirenyu-2016'].map(JR.byId).filter(Boolean);
  }

  function entryRow(e) {
    var term = e.term || {};
    var names = JR.unique([term.primary].concat(term.variants || [])).slice(0, 3);
    var all = e.traits || [];
    var traits = all.slice(0, 2);
    var rest = all.length - traits.length;
    return '<li class="home-entry">' +
      '<a class="home-entry__link" href="#/entry/' + JR.param(e.id) + '">' +
      '<span class="home-entry__era">' + JR.esc(e.dateDisplay) + '</span>' +
      '<span class="home-entry__main">' +
      '<span class="home-entry__title">' + JR.esc(e.title) + '</span>' +
      '<span class="home-entry__work">' + JR.esc(e.work || '') + (e.creator ? ' · ' + JR.esc(e.creator) : '') + '</span>' +
      '</span>' +
      '<span class="home-entry__names">' + JR.esc(names.join(' / ')) + '</span>' +
      '<span class="home-entry__traits">' +
      traits.map(function (t) { return '<span class="tag">' + JR.esc(JR.traitLabel(t)) + '</span>'; }).join('') +
      (rest > 0 ? '<span class="tag tag--plain">另 ' + rest + ' 项</span>' : '') +
      '</span>' +
      '<span class="home-entry__arrow" aria-hidden="true">' + JR.icon('arrow') + '</span>' +
      '</a></li>';
  }

  function plate(item, index) {
    var url = '#/db?topic=' + item.topic;
    var title = JR.topics[item.topic].title;
    var count = JR.entries.filter(function (e) { return JR.inTopic(e, item.topic); }).length;
    var art = item.art || '<figure class="plate__figure"><a href="' + url + '" aria-label="浏览' + title + '条目">' +
      JR.figure(item.figure) + '</a><figcaption>' + JR.artCaption(item.figure) + '</figcaption></figure>';
    return '<li class="plate"><div class="plate__text">' +
      '<a class="plate__link" href="' + url + '">0' + (index + 1) + '　' + title + ' · ' + count + ' 条' + JR.icon('arrow') + '</a>' +
      '<h3>' + JR.esc(item.question) + '</h3>' +
      '<p class="plate__body">' + JR.esc(item.body) + '</p>' +
      '<div class="plate__links">' + item.links.map(function (link) {
        return '<a class="quiet-link" href="' + link[1] + '">' + JR.esc(link[0]) + '</a>';
      }).join('') + '</div></div>' + art + '</li>';
  }

  function render() {
    var n = JR.entries.length;
    var featuredList = featured();
    var assetRoot = JR.escAttr(window.JR_FIGURE_ASSET_ROOT || 'assets/');
    var conf = ['确证', '版本存异', '待核'].map(function (id) {
      return '<li class="home-conf__item"><span class="badge ' + (id === '确证' ? 'badge--ok' : id === '版本存异' ? 'badge--warn' : 'badge--unknown') + '">' + JR.esc(id) + '</span><span class="mono">' + countConfidence(id) + '</span></li>';
    }).join('');

    return '' +
      /* ------------------------------------------------ 开篇 */
      '<section class="hero">' +
      '<div class="wrap hero__grid">' +
      '<div class="hero__copy">' +
      '<p class="hero__overline">跨文化神话研究档案</p>' +
      '<h1 class="display hero__title">从鲛人<span class="hero__title-line">到美人鱼</span></h1>' +
      '<p class="hero__sub">从古籍、译名与当代作品中，<br>追索鲛人、塞壬与美人鱼的演变。</p>' +
      '<form class="hero__cta" role="search" aria-label="检索资料库">' +
      '<div class="search hero__search">' + JR.icon('search') +
      '<label class="sr-only" for="home-q">搜索题名、异名或引文</label>' +
      '<input class="input" id="home-q" name="q" type="search" placeholder="题名、异名、引文" maxlength="80">' +
      '</div>' +
      '<button class="btn btn--solid" type="submit">检索</button>' +
      '</form>' +
      '<div class="hero__links">' +
      '<a class="text-link" href="#/db">浏览资料库' + JR.icon('arrow') + '</a>' +
      '<a class="text-link" href="#/timeline">沿时间轴阅读' + JR.icon('arrow') + '</a>' +
      '</div>' +
      '</div>' +
      '<figure class="hero__visual">' +
      '<img class="hero__art" src="' + assetRoot + 'jiaoren.webp" srcset="' + assetRoot + 'jiaoren-720.webp 720w, ' + assetRoot + 'jiaoren.webp 1448w" sizes="(max-width: 680px) 92vw, 55vw" width="1448" height="1086" fetchpriority="high" alt="海浪中的鲛人手执薄绡，珠滴顺着绡纱滑落。">' +
      '<figcaption class="hero__note"><strong>鲛人 · 织绡与泣珠</strong><span>AI 创作示意</span></figcaption>' +
      '</figure>' +
      '</div>' +
      '</section>' +

      '<section class="section home-lineages">' +
      '<div class="wrap">' +
      '<div class="section-head section-head--row">' +
      '<h2 class="section-title">从三个问题读起</h2>' +
      '<a class="text-link" href="#/terms">看名称如何交汇' + JR.icon('arrow') + '</a></div>' +
      '<ol class="plates">' + lineages().map(plate).join('') + '</ol>' +
      '</div></section>' +

      /* ------------------------------------------------ 数据的形状 */
      '<section class="section section--tight home-data">' +
      '<div class="wrap home-data__grid">' +
      '<div class="home-data__left">' +
      '<h2 class="section-title section-title--sm">收录 ' + n + ' 条记录</h2>' +
      '<p class="section-desc">从古籍与图像、各地译名到当代作品。下列标记说明出处的核对情况，引用前请查阅原典。</p>' +
      '<ul class="home-conf" aria-label="置信度分布">' + conf + '</ul>' +
      '<div class="home-methods"><a class="quiet-link" href="#/about">收录与研究方法</a>' +
      '<a class="quiet-link" href="#/about?section=bib">参考书目</a><a class="quiet-link" href="#/about?section=cite">如何引用</a></div>' +
      '</div>' +
      '<div class="home-data__right">' +
      '<div class="home-hist">' +
      '<div class="home-hist__head"><h3>条目按世纪分布</h3><a class="quiet-link" href="#/timeline">打开时间轴</a></div>' +
      (histogram() || '<p class="caption">年代记录暂不足以绘制分布。</p>') +
      '</div>' +
      '</div>' +
      '</div>' +
      '</section>' +

      /* ------------------------------------------------ 精选条目 */
      '<section class="section home-featured">' +
      '<div class="wrap">' +
      '<div class="section-head section-head--row">' +
      '<h2 class="section-title">条目选读</h2>' +
      '<a class="text-link" href="#/db">浏览全部 ' + n + ' 条' + JR.icon('arrow') + '</a>' +
      '</div>' +
      '<ol class="home-entries">' + featuredList.map(entryRow).join('') + '</ol>' +
      '</div>' +
      '</section>';
  }

  function mount(root) {
    var form = root.querySelector('.hero__cta');
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      JR.go('db', { q: form.elements.q.value.trim() });
    });
  }

  JR.page('home', {
    title: '首页',
    render: render,
    mount: mount
  });
})();
