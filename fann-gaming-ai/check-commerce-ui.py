"""Browser acceptance against built production pages; every network request is intercepted."""
import json
import os
import mimetypes
from pathlib import Path
import sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(os.environ.get('FANN_BUILD_OUT', 'node_modules/.fann-production')).resolve()
sys.path.insert(0, str(Path(__file__).resolve().parent))
import production
ORIGIN = 'https://180.184.177.162'
USER = 'user-' + 'a' * 24
TARGET = 'user-' + 'b' * 24
GAMES = [{'id':'metal-max','name':'Metal Max','currencies':{'ISC':{'name':'ISC','per_yuan':10}}},
         {'id':'guandan','name':'掼蛋','currencies':{'diamonds':{'name':'钻石','per_yuan':100}}}]

with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge')
    for admin in (False, True):
        context = browser.new_context(viewport={'width':1440,'height':1100})
        requests, submissions, errors, orders = [], [], [], []
        topups = []
        enabled = [True]
        def route(r):
            url = urlparse(r.request.url)
            assert url.netloc == '180.184.177.162', r.request.url
            requests.append(url.path)
            path = url.path
            if path == '/games/store-api/catalog': return r.fulfill(json=production.catalog())
            if path == '/v1/me': return r.fulfill(json={'user':{'id':USER,'email':'player@example.test','display_name':'玩家'}, 'roles':['admin'] if admin else ['customer']})
            if path == '/v1/me/wallet': return r.fulfill(json={'status':'ready','balance_cny':'20.00','used_cny':'0.00'})
            if path.startswith('/v1/game-commerce/'):
                tail = path.removeprefix('/v1/game-commerce/')
                if tail == 'catalog': return r.fulfill(json={'games':GAMES,'exchange_ready':True})
                if tail == 'admin/accounts': return r.fulfill(json={'accounts':[{'id':TARGET,'display_name':'目标玩家','email':'target@example.test'}]})
                if 'characters/' in tail:
                    if admin: assert TARGET in tail
                    return r.fulfill(json={'characters':[{'id':'Player-1','name':'指挥官小明','detail':'场景 200001','balances':{'ISC':100}}]})
                if tail == 'orders' and r.request.method == 'GET': return r.fulfill(json={'orders':orders})
                if tail in ('admin/grants','orders'):
                    body = r.request.post_data_json
                    submissions.append(body)
                    if len(submissions)==1: return r.fulfill(status=503,json={'detail':'结果待确认，请重试原订单'})
                    assert submissions[0] == body
                    order={'id':'c'*32,'kind':'grant' if admin else 'purchase','game':'metal-max','currency':'ISC','recipient':{'id':'Player-1','name':'指挥官小明','detail':'场景 200001'},'state':'delivered','amount':25 if admin else 30,'price_fen':0 if admin else 300,'message':'','created_at':'2026-12-29'}
                    orders.append(order)
                    return r.fulfill(json=order)
                if tail == 'topups/options': return r.fulfill(json={'ready':enabled[0],'methods':[{'id':'alipay','name':'支付宝'}] if enabled[0] else [],'options':[{'quantity':1,'credit_cny':'7.30'}]})
                if tail == 'topups/quote': return r.fulfill(json={'quantity':1,'method':'alipay','price_fen':730,'credit_cny':'7.30'})
                if tail == 'topups':
                    if r.request.method=='GET': return r.fulfill(json={'orders':topups})
                    assert set(r.request.post_data_json)=={'request_id','quantity','method','price_fen','credit_cny'}
                    order={'id':'d'*32,'state':'pending','price_fen':730,'credit_cny':'7.30','checkout':{'url':'https://cashier.example.test','fields':{'sign':'fixture'}},'created_at':1}
                    topups.append(order)
                    return r.fulfill(json=order)
                if tail.startswith('topups/'):
                    return r.fulfill(json={**topups[0],'state':'paid','checkout':None})
                raise AssertionError(tail)
            file = ROOT/path.lstrip('/')
            if file.is_dir(): file /= 'index.html'
            if file.is_file(): return r.fulfill(path=str(file),content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')
            return r.fulfill(status=404,body='not found')
        context.route('**/*',route)
        page = context.new_page(); page.set_default_timeout(10000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(ORIGIN+'/zh/fann-gaming-ai/#'+('admin-credits' if admin else 'exchange'))
        if admin:
            page.get_by_label('搜索账号',exact=True).fill('target')
            page.get_by_role('button',name='搜索',exact=True).click()
            page.get_by_role('button',name='目标玩家 target@example.test').click()
            page.get_by_label('发放数量',exact=True).fill('25')
            page.get_by_label('操作原因',exact=True).fill('验收补偿')
        else:
            assert page.get_by_role('link',name='游戏币管理',exact=True).count()==0
            page.get_by_label('使用钱包金额（元）',exact=True).fill('3')
        page.get_by_label('角色 / 存档',exact=True).select_option('Player-1')
        page.get_by_role('button',name='核对订单',exact=True).click()
        page.get_by_role('region',name='确认订单').wait_for()
        page.get_by_role('button',name='确认发放' if admin else '确认扣款并兑换',exact=True).click()
        page.get_by_role('alert').wait_for()
        page.reload()
        page.get_by_role('button',name='重试原订单',exact=True).click()
        page.get_by_role('status').filter(has_text='已到账').wait_for()
        assert submissions[0] == submissions[1]
        assert submissions[1]['account']==TARGET if admin else 'account' not in submissions[1]
        page.screenshot(path=str(ROOT/('admin.png' if admin else 'exchange.png')),full_page=True)
        if not admin:
            page.goto(ORIGIN+'/zh/account/?view=wallet&recharge=1')
            page.get_by_role('dialog').wait_for()
            page.get_by_role('button',name='核对支付金额',exact=True).click()
            page.get_by_role('button',name='创建支付订单',exact=True).click()
            page.get_by_role('button',name='前往安全收银台支付',exact=True).wait_for()
            assert '充值成功' not in page.get_by_role('dialog').inner_text()
            page.get_by_role('button',name='查询支付结果',exact=True).click()
            page.get_by_role('heading',name='充值成功',exact=True).wait_for()
            page.get_by_role('button',name='关闭',exact=True).click()
            enabled[0]=False
            page.get_by_role('button',name='充值',exact=True).click()
            page.get_by_role('status').filter(has_text='在线充值暂未开放').wait_for()
            assert not page.get_by_role('link',name='打开邮件').count()
            page.screenshot(path=str(ROOT/'wallet.png'),full_page=True)
            page.goto(ORIGIN+'/zh/fann-gaming-ai/#admin-credits')
            page.get_by_text('仅管理员可操作').wait_for()
        assert not errors, errors
        assert not any('store-test' in s for s in requests)
        print('admin' if admin else 'customer','browser flow passed;',len(requests),'intercepted requests')
        context.close()
    browser.close()
