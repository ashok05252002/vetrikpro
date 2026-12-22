import json,sys
from PIL import Image,ImageDraw,ImageFont
import qrcode
import os
B=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')+'/'
M=json.load(open(B+'manifest.json'))
FONTS=M['brand']['fonts']
data={"fullName":sys.argv[1] if len(sys.argv)>1 else "Maria Peter Rufin M","designation":"Software Developer Intern","employeeCode":"VSPL-0007","bloodGroup":"B+","phone":"+91 98765 43210","emergencyContact":"Peter Rufin · +91 98765 00000","dateOfJoining":"10 Dec 2026","validTill":"31 Mar 2027","cardUrl":"https://hrms.vetrik.in/card/maria"}
# sample photo: soft avatar
def sample_photo(s):
    im=Image.new('RGB',(s,s),'#C9D6B8');d=ImageDraw.Draw(im)
    d.ellipse([s*.32,s*.18,s*.68,s*.54],fill='#6E7270');d.ellipse([s*.15,s*.58,s*.85,s*1.25],fill='#6E7270');return im
def font(kind,w,size): return ImageFont.truetype(B+FONTS[kind]['files'][str(w)],int(size))
def fill(t): 
    import re
    return re.sub(r'\{(\w+)\}',lambda m:data.get(m.group(1),''),t)
def wrap(d,txt,f,maxw):
    words=txt.split();lines=[];cur=''
    for w in words:
        t=(cur+' '+w).strip()
        if d.textlength(t,font=f)<=maxw or not cur: cur=t
        else: lines.append(cur);cur=w
    if cur: lines.append(cur)
    return lines
def fit(d,txt,L):
    maxw=L.get('maxWidth',2000);ml=L.get('maxLines',1);size=L['fontSize'];mn=L.get('minFontSize',size)
    s=size
    while s>=mn:
        f=font(L['font'],L['weight'],s)
        if d.textlength(txt,font=f)<=maxw: return f,s,[txt]
        s-=1
    s=size
    while True:
        f=font(L['font'],L['weight'],s);lines=wrap(d,txt,f,maxw)
        if (len(lines)<=ml and all(d.textlength(x,font=f)<=maxw for x in lines)) or s<=mn: return f,s,lines[:ml]
        s-=1
def draw_text(d,L,x0,y,align):
    txt=L.get('text') or (fill(L['template']) if 'template' in L else data.get(L['field'],''))
    if L.get('hideIfEmpty') and not data.get(L['hideIfEmpty']): return y
    f,s,lines=fit(d,txt,L);lh=s*L.get('lineHeight',1.2)
    for ln in lines:
        w=d.textlength(ln,font=f);x=x0 if align=='left' else (x0-w/2 if align=='center' else x0-w)
        d.text((x,y),ln,font=f,fill=L['color']);y+=lh
    return y
def draw_layers(im,layers,variant):
    d=ImageDraw.Draw(im)
    for L in layers:
        t=L['type']
        if t=='fill': d.rectangle([0,0,im.width,im.height],fill=L['color'])
        elif t=='image' and 'src' in L:
            s=Image.open(B+L['src'].replace('{variant}',variant)).convert('RGBA').resize((L['width'],L['height']),Image.LANCZOS);im.alpha_composite(s,(L['x'],L['y']))
        elif t=='photo':
            r=L['r'];p=sample_photo(2*r).convert('RGBA');m=Image.new('L',(2*r,2*r),0);ImageDraw.Draw(m).ellipse([0,0,2*r,2*r],fill=255)
            im.paste(p,(L['cx']-r,L['cy']-r),m)
        elif t=='qr':
            q=qrcode.QRCode(border=0);q.add_data(data[L['field']]);q.make()
            qi=q.make_image(fill_color=L['color'],back_color=L['background']).convert('RGBA').resize((L['size'],L['size']),Image.NEAREST);im.alpha_composite(qi,(L['x'],L['y']))
        elif t in('text','stack'):
            items=L['items'] if t=='stack' else [L]
            y=L['y']
            for it in items:
                y=draw_text(d,it,L['x'] if t=='stack' else it['x'],y if t=='stack' else it['y'],L.get('align','left') if t=='stack' else it.get('align','left'))+it.get('gapAfter',0)
    return im
outs=[]
for T in M['templates']:
    if T.get('kind')=='html':continue
    if 'sides' in T:
        for v in T['variants']:
            for side,S in T['sides'].items():
                im=Image.new('RGBA',tuple(T['size']),'white');draw_layers(im,S['layers'],v);n=B+f'reference-previews/prev_{T["id"]}_{v}_{side}.png';im.save(n);outs.append(n)
    else:
        im=Image.new('RGBA',tuple(T['size']),'white');draw_layers(im,T['layers'],'');n=B+f'reference-previews/prev_{T["id"]}.png';im.save(n);outs.append(n)
print('\n'.join(outs))
