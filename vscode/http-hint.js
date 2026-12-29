// Hinweis, wenn die Seite ohne sicheren Kontext läuft (http:// statt https:// oder localhost):
// Dort sperrt der Browser Webviews, das Claude-Fenster bliebe ohne Meldung leer.
// nginx bindet die Datei in die VS-Code-Seite ein (run.sh), data-lang ist die Option ui_language.
(() => {
    if (window.isSecureContext) return;
    const set = document.currentScript.dataset.lang;
    const lang = set === 'de' || set === 'en' ? set : navigator.language;
    const [text, close] = lang.toLowerCase().startsWith('de')
        ? ['Home Assistant ist über http:// geöffnet. Der Browser sperrt dabei Fenster von Erweiterungen wie Claude Code, sie bleiben leer. Bitte Home Assistant über die https://-Adresse öffnen.', 'Schließen']
        : ['Home Assistant is open over http://. The browser blocks extension windows such as Claude Code there, so they stay empty. Please open Home Assistant using its https:// address.', 'Close'];

    const bar = document.createElement('div');
    bar.id = 'vscode-http-hint';
    bar.setAttribute('role', 'alert');
    bar.style.cssText = 'position:fixed;left:50%;bottom:36px;transform:translateX(-50%);z-index:100000;box-sizing:border-box;'
        + 'width:max-content;max-width:min(640px,calc(100vw - 24px));display:flex;gap:16px;align-items:center;padding:12px 16px;'
        + 'border-radius:6px;background:#5c3b00;color:#fff;font:14px/1.45 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.35)';
    const message = document.createElement('span');
    message.textContent = text;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = close;
    button.style.cssText = 'flex:none;padding:6px 12px;border:1px solid #fff;border-radius:4px;background:transparent;color:#fff;font:inherit;cursor:pointer';
    button.addEventListener('click', () => bar.remove());
    bar.append(message, button);
    document.body.append(bar);
})();
