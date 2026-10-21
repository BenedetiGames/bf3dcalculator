"""Teste de interface (modo demonstração). Rodar: python3 test/e2e.py  (precisa de playwright + chromium)"""
import sys, threading, http.server, socketserver, os, functools, io
from playwright.sync_api import sync_playwright
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
Handler.log_message = lambda *a, **k: None
srv = socketserver.TCPServer(('127.0.0.1', 0), Handler); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{port}/index.html'

fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)

img = io.BytesIO(); Image.new('RGB', (900, 700), (200, 80, 40)).save(img, 'JPEG'); open('/tmp/_t.jpg', 'wb').write(img.getvalue())

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1200, 'height': 900}); pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route('**/fonts.g*', lambda r: r.abort()); pg.route('**/cdn.jsdelivr.net/**', lambda r: r.abort())
    pg.goto(URL); pg.wait_for_selector('#tabs:not([hidden])')
    check('demonstra' in pg.inner_text('#chip').lower(), 'chip mostra modo demonstração')
    check(pg.locator('.empty h3').inner_text().startswith('Seu catálogo está vazio'), 'catálogo vazio no início')

    # ---- estoque: filamento com duas compras ----
    pg.click('[data-tab=estoque]')
    pg.click('[data-act=newitem][data-kind=filamento]')
    pg.fill('#i-name', 'PETG'); pg.fill('#i-color', 'Preto'); pg.fill('#i-fq', '1'); pg.fill('#i-ft', '79')
    pg.click('[data-act=saveitem]')
    check('PETG' in pg.inner_text('#view'), 'filamento criado')
    pg.click('[data-act=openitem]')
    pg.select_option('#m-kind', 'compra'); pg.fill('#m-qty', '2'); pg.fill('#m-total', '178'); pg.click('[data-act=addmove]')
    txt = pg.inner_text('#isum')
    check('85,67' in txt and 'média de 2 compras' in txt, 'preço médio R$ 85,67 após 2 compras: ' + txt.replace('\n', ' | '))
    check('3 kg' in txt.replace(' ', ' '), 'estoque 3 kg')
    pg.select_option('#m-kind', 'baixa'); pg.fill('#m-qty', '0,5'); pg.click('[data-act=addmove]')
    check('2,5 kg' in pg.inner_text('#isum').replace(' ', ' '), 'baixa de 0,5 kg')
    pg.click('#backBtn')

    # ---- consumíveis ----
    pg.click('[data-act=newitem][data-kind=consumivel]')
    pg.fill('#i-name', 'Bico 0.4'); pg.fill('#i-life', '300'); pg.select_option('#i-basis', 'hora'); pg.fill('#i-fq', '3'); pg.fill('#i-ft', '90')
    pg.click('[data-act=saveitem]')
    pg.click('[data-act=newitem][data-kind=consumivel]')
    pg.fill('#i-name', 'Cola instantânea'); pg.fill('#i-life', '150'); pg.select_option('#i-basis', 'peca'); pg.fill('#i-fq', '1'); pg.fill('#i-ft', '15')
    pg.click('[data-act=saveitem]')
    body = pg.inner_text('#view').replace(' ', ' ')
    check('R$ 0,10/h' in body or 'R$ 0,25/h' in body, 'custo por hora mostra energia + bico: ' + [l for l in body.split('\n') if '/h' in l][0])
    check('0,25' in body, 'custo/hora total 0,15 energia + 0,10 bico = 0,25')

    # ---- produto com foto ----
    pg.click('[data-tab=catalogo]'); pg.click('[data-act=new]')
    pg.fill('#f-name', 'Chaveiro teste'); pg.fill('#f-cat', 'Chaveiros')
    pg.select_option('#f-mat', index=1)
    pg.fill('#f-w', '22'); pg.fill('#f-per', '16'); pg.fill('#f-th', '1'); pg.fill('#f-tm', '18'); pg.fill('#f-comp', '0,40'); pg.fill('#f-price', '4,50')
    pg.click('[data-act=addextra]')
    check(pg.locator('#extras select').count() == 1, 'consumível por peça adicionável')
    pg.fill('#xq0', '1')
    res = pg.inner_text('#res').replace(' ', ' ')
    check('Consumíveis por peça' in res and 'R$ 0,10' in res, 'detalhe mostra consumível por peça')
    check('Consumíveis por hora' in res, 'detalhe mostra consumível por hora')
    pg.set_input_files('#photoIn', '/tmp/_t.jpg'); pg.wait_for_selector('.thumb img')
    check(pg.locator('.thumb').count() == 1, 'foto adicionada')
    pg.click('[data-act=save]:visible >> nth=0'); pg.wait_for_selector('.card')
    check(pg.locator('.card .ph img').count() == 1, 'miniatura da foto no catálogo')
    check('Chaveiro teste' in pg.inner_text('#grid'), 'item no catálogo')

    # ---- reabrir, trocar de filamento muda o custo ----
    pg.click('.card'); pg.wait_for_selector('#f-name')
    check(pg.input_value('#f-name') == 'Chaveiro teste', 'item reabre com os dados')
    check(pg.locator('.thumb img').count() == 1, 'foto volta ao reabrir')
    c_before = pg.inner_text('#barcost')
    pg.select_option('#f-mat', '')
    c_after = pg.inner_text('#barcost')
    check(c_before != c_after, f'trocar filamento muda o custo ({c_before} -> {c_after})')
    pg.click('#backBtn'); 
    if pg.locator('#backBtn').count(): pg.click('#backBtn')

    # ---- venda ----
    pg.click('[data-tab=vendas]'); pg.fill('#s-qty', '64'); pg.click('[data-act=addsale]')
    check('Chaveiro teste' in pg.inner_text('.list'), 'venda registrada no histórico')

    # ---- persistência após recarregar ----
    pg.reload(); pg.wait_for_selector('#tabs:not([hidden])'); pg.click('[data-tab=catalogo]')
    check('Chaveiro teste' in pg.inner_text('#grid'), 'item persiste após recarregar')
    pg.click('[data-tab=estoque]'); check('PETG' in pg.inner_text('#view') and 'Bico 0.4' in pg.inner_text('#view'), 'estoque persiste')

    # ---- item sem custo: falta custo ----
    pg.click('[data-tab=catalogo]'); pg.click('[data-act=new]'); pg.fill('#f-name', 'Sem custo'); pg.fill('#f-price', '22,06')
    check('sem custo' in pg.inner_text('.livebar').lower(), 'barra mostra sem custo')
    pg.click('[data-act=save]:visible >> nth=0'); pg.wait_for_selector('.card')
    check('falta custo' in pg.inner_text('#grid'), 'card mostra falta custo')

    # ---- ajustes ----
    pg.click('[data-tab=ajustes]'); pg.fill('#s-fb', '90')
    pg.wait_for_timeout(900)
    check('Modo demonstração' in pg.inner_text('#view'), 'ajustes avisa modo demonstração')
    pg.click('[data-act=diag]'); pg.wait_for_selector('.sale')

    # ---- celular ----
    m = b.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True, has_touch=True); mp = m.new_page()
    mp.route('**/fonts.g*', lambda r: r.abort()); mp.route('**/cdn.jsdelivr.net/**', lambda r: r.abort())
    mp.goto(URL); mp.wait_for_selector('#tabs:not([hidden])')
    check(mp.evaluate('document.documentElement.scrollWidth <= 391'), 'sem rolagem horizontal no catálogo (390px)')
    for t in ['estoque', 'vendas', 'ajustes']:
        mp.click(f'[data-tab={t}]')
        check(mp.evaluate('document.documentElement.scrollWidth <= 391'), f'sem rolagem horizontal em {t}')
    mp.click('[data-tab=catalogo]'); mp.click('[data-act=new]')
    check(mp.evaluate('document.documentElement.scrollWidth <= 391'), 'sem rolagem horizontal no editor')
    mp.screenshot(path='/tmp/_mobile_editor.png', full_page=True)
    pg.screenshot(path='/tmp/_desktop.png', full_page=True)
    check(not errs, 'sem erros de JavaScript: ' + '; '.join(errs))
    b.close()
print('FALHAS: %d' % len(fails) if fails else 'TODOS OS TESTES DE INTERFACE PASSARAM')
sys.exit(1 if fails else 0)
