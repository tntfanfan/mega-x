// Loaded only by the test entry on the game origin. Never modify a player
// model, call a game controller, or send credentials to the parent.
const shop = 'https://180.184.177.162';
const params = new URLSearchParams(location.search);
if (window.parent !== window && location.pathname === '/store-test.html' &&
    params.get('embed') === 'megax' && params.get('testIsc') === '1') {
    let role = '', previous, timer;
    const card = document.createElement('div');
    card.id = 'fann-isc-receipt';
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');
    card.style.cssText = [
        'position:fixed', 'z-index:2147483646', 'top:max(12%,env(safe-area-inset-top))',
        'left:50%', 'transform:translateX(-50%)', 'pointer-events:none',
        'background:rgba(10,24,32,.97)', 'border:1px solid #b3fa5170',
        'border-radius:12px', 'padding:13px 22px', 'max-width:93vw',
        'box-shadow:0 8px 36px #0008', 'text-align:center', 'color:white',
        'font:600 14px/1.55 system-ui,"Microsoft Yahei",sans-serif',
    ].join(';');
    const title = document.createElement('strong');
    title.style.cssText = 'display:block;color:#b3fa51;font-size:19px';
    const detail = document.createElement('span');
    card.append(title, detail);
    card.hidden = true;
    document.body.append(card);
    function sync() {
        const game = window.app;
        const next = game?._inWorld && game.isConnected?.() && /^Player-[1-9]\d*$/.test(game.uid)
            ? game.uid : '';
        if (role === next) return;
        role = next;
        previous = undefined;
        card.hidden = true;
        window.parent.postMessage({ type: 'fann:active-role', role }, shop);
    }
    window.addEventListener('message', e => {
        if (e.origin !== shop || e.source !== window.parent || e.data?.type !== 'fann:test-isc') return;
        sync();
        const { coins, lang } = e.data;
        if (!role || e.data.role !== role || !Number.isSafeInteger(coins) ||
            coins < 0 || (previous !== undefined && coins <= previous)) return;
        const delta = coins - previous;
        previous = coins;
        if (!delta) return; // Baseline for this character, including a reload.
        const value = coins.toLocaleString();
        title.textContent = lang === 'en' ? `+ ${delta} test ISC received` : `测试到账  +${delta} ISC`;
        detail.textContent = lang === 'en' ? `Test balance ${value} ISC · Live balance unchanged`
            : `测试余额 ${value} ISC · 正式余额未变`;
        card.hidden = false;
        clearTimeout(timer);
        timer = setTimeout(() => { card.hidden = true; }, 5200);
    });
    const check = setInterval(sync, 400);
    window.addEventListener('pagehide', () => {
        clearInterval(check);
        clearTimeout(timer);
        window.parent.postMessage({ type: 'fann:active-role', role: '' }, shop);
    }, { once: true });
}
