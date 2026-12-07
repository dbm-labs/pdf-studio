import { ArrowDownToLine, ArrowRight, Check, ChevronRight, FileText, FolderOpen, Github, Heart, Languages,
  Menu, Moon, ShieldCheck, SlidersHorizontal, Sun, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Workbench } from './components/workbench';
import { Button } from './components/ui/button';
import { useStudio } from './store';
import { groups, tools } from './tools';
import type { Tool } from './pdf/model';

const repository = 'https://github.com/DevByMySelf/pdf-studio';
const base = import.meta.env.BASE_URL;

export function App() {
  const { t, i18n } = useTranslation();
  const { tool, select, language, theme, toggleLanguage, toggleTheme } = useStudio();
  const [menu, setMenu] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const { Icon, color } = tools[tool];

  useEffect(() => {
    void i18n.changeLanguage(language);
    document.documentElement.lang = language;
  }, [i18n, language]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#151422' : '#f8f9fd');
  }, [theme]);
  useEffect(() => {
    if (!menu) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenu(false);
        document.getElementById('mobile-menu-toggle')?.focus();
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menu]);
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let mounted = true;
    void navigator.serviceWorker.register(base + 'sw.js', { scope: base })
      .then(() => navigator.serviceWorker.ready)
      .then(() => { if (mounted) setOfflineReady(true); })
      .catch(() => {});
    return () => { mounted = false; };
  }, []);

  function choose(next: Tool) {
    select(next);
    setMenu(false);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => document.getElementById('tool-title')?.focus({ preventScroll: true }));
  }

  return <div className="app-shell">
    {menu && <button className="menu-backdrop" aria-label={t('closeMenu')} onClick={() => setMenu(false)} />}
    <aside className={`sidebar ${menu ? 'sidebar-open' : ''}`} id="tool-navigation">
      <div className="sidebar-brand">
        <img src={base + 'icon.svg'} width={37} height={37} alt="" />
        <div><strong>PDF Studio</strong><small>DevByMySelf</small></div>
        <Button className="mobile-close" variant="ghost" size="icon" aria-label={t('closeMenu')}
          onClick={() => { setMenu(false); document.getElementById('mobile-menu-toggle')?.focus(); }}><X size={19} /></Button>
      </div>
      <nav aria-label={t('tools')}>
        {groups.map((group) => <div className="nav-group" key={group.label}>
          <h2>{t(group.label)}</h2>
          {group.tools.map((item) => {
            const ToolIcon = tools[item].Icon;
            return <button type="button" key={item} onClick={() => choose(item)} aria-current={tool === item ? 'page' : undefined}>
              <ToolIcon size={19} strokeWidth={1.8} /><span>{t(`tool.${item}.name`)}</span>
              {tool === item && <ChevronRight className="nav-chevron" size={15} />}
            </button>;
          })}
        </div>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-privacy"><ShieldCheck size={17} /><span>{t('privacyShort')}</span></div>
        <a href={repository} target="_blank" rel="noreferrer"><Github size={18} />{t('source')}</a>
      </div>
    </aside>

    <div className="main-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Button id="mobile-menu-toggle" className="mobile-menu" variant="outline" size="icon" aria-label={t('menu')}
            aria-controls="tool-navigation" aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu size={21} /></Button>
          <div className="breadcrumbs"><span>{t('tools')}</span><ChevronRight size={14} /><strong>{t(`tool.${tool}.name`)}</strong></div>
          <div className="mobile-brand">PDF Studio</div>
          <div className="top-actions">
            <Button variant="outline" size="small" aria-label={t('language')} onClick={toggleLanguage}>
              <Languages size={17} />{language === 'th' ? 'ไทย' : 'EN'}
            </Button>
            <Button variant="outline" size="icon" aria-label={t('theme')} aria-pressed={theme === 'dark'} onClick={toggleTheme}>
              {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
            </Button>
          </div>
        </div>
      </header>

      <main className="main-content">
        <section className="hero" aria-labelledby="tool-title">
          <div className="hero-copy">
            <div className={`tool-icon ${color}`}><Icon size={29} strokeWidth={1.8} /></div>
            <h1 id="tool-title" tabIndex={-1}>{t(`tool.${tool}.name`)}</h1>
            <p>{t(`tool.${tool}.description`)}</p>
          </div>
          <div className="hero-art" aria-hidden="true">
            <i className="art-orbit orbit-outer" /><i className="art-orbit orbit-inner" />
            <i className="art-dot dot-one" /><i className="art-dot dot-two" /><i className="art-dot dot-three" />
            <div className="paper paper-back" />
            <div className="paper paper-front"><FileText size={36} strokeWidth={1.6} /><span>PDF</span></div>
            <div className="paper-check"><Check size={16} strokeWidth={2.5} /></div>
          </div>
        </section>

        <Workbench key={tool} tool={tool} />

        <div className="privacy-banner">
          <div className="privacy-icon"><ShieldCheck size={21} strokeWidth={1.85} /></div>
          <p>{t('privacy')}</p>
        </div>

        <section className="how" aria-labelledby="how-title">
          <h2 id="how-title">{t('instructions')}</h2>
          <div className="how-grid">
            <div><FolderOpen size={19} /><span>{t('stepPick')}</span></div>
            <div><SlidersHorizontal size={19} /><span>{t(tool === 'preview' ? 'stepPreview' : 'stepAdjust')}</span></div>
            {tool !== 'preview' && <div><ArrowDownToLine size={19} /><span>{t('stepSave')}</span></div>}
          </div>
        </section>

        <section className="other-tools" aria-labelledby="other-title">
          <h2 id="other-title">{t('otherTools')}</h2>
          <div className="other-grid">{(Object.keys(tools) as Tool[]).filter((item) => item !== tool).map((item) => {
            const { Icon: ItemIcon, color: itemColor } = tools[item];
            return <button type="button" key={item} onClick={() => choose(item)}>
              <span className={`tool-icon ${itemColor}`}><ItemIcon size={20} /></span>
              <span>{t(`tool.${item}.name`)}</span><ArrowRight size={16} />
            </button>;
          })}</div>
        </section>

        <footer className="footer">
          <span><Heart size={15} />{t('tagline')}</span>
          {offlineReady && <span className="offline"><Check size={15} />{t('offlineReady')}</span>}
        </footer>
      </main>
    </div>
  </div>;
}
