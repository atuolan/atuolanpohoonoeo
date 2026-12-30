import json
from PIL import Image
S='/tmp/claude-0/s/811362801077/scratchpad/'
L={(f['sp'],f['c']):f for f in json.load(open(S+'faces.json'))}
PAW=["..oooooo..",".offffffo.","offpffpffo","opffffffpo","ofppffppfo"[:0] or "offfppfffo","offppppffo","offppppffo",".offffffo.","..oooooo.."]
def grid(rows):
    w=max(map(len,rows)); return [[(r[x] if x<len(r) and r[x] not in '. ' else None) for x in range(w)] for r in rows]
def head(sp,c):
    g=grid(L[(sp,c)]['rows']); W=len(g[0]); H=len(g)
    if sp=='cat': inside=lambda x,y:(y<=20 and 13<=x<=42) or (y==21 and 19<=x<=35)
    elif sp=='ferret': inside=lambda x,y:x>=29 and y<=18
    else:
        d={'husky':0,'redShiba':0,'blackShiba':0,'corgi':2}.get(c)
        if d is None: inside=lambda x,y:(y<=14 and 11<=x<=42) or (y==15 and 18<=x<=36) or (y==16 and 21<=x<=33)
        else: inside=lambda x,y:(y<=15+d and 16<=x<=42) or (y==16+d and 18<=x<=36) or (y==17+d and 21<=x<=33)
    out=[[None]*(W+12) for _ in range(H+16)]
    for y in range(H):
        for x in range(W):
            if g[y][x] and inside(x,y): out[y+4][x+6]=g[y][x]
    return out,g
def outline(g):
    H,W=len(g),len(g[0]); add=[]
    for y in range(H):
        for x in range(W):
            if g[y][x]: continue
            for dx,dy in((1,0),(-1,0),(0,1),(0,-1)):
                X,Y=x+dx,y+dy
                if 0<=X<W and 0<=Y<H and g[Y][X] and g[Y][X]!='o': add.append((x,y)); break
    for x,y in add: g[y][x]='o'
def epx(g):
    H,W=len(g),len(g[0]); o=[[None]*(W*2) for _ in range(H*2)]
    a=lambda x,y:g[y][x] if 0<=x<W and 0<=y<H else None
    for y in range(H):
        for x in range(W):
            P=g[y][x];A=a(x,y-1);B=a(x+1,y);C=a(x-1,y);D=a(x,y+1)
            e=[P]*4
            if C==A and C!=D and A!=B: e[0]=A
            if A==B and A!=C and B!=D: e[1]=B
            if D==C and D!=B and C!=A: e[2]=C
            if B==D and B!=A and D!=C: e[3]=D
            o[y*2][x*2],o[y*2][x*2+1],o[y*2+1][x*2],o[y*2+1][x*2+1]=e
    return o
def paste(g,sprite,x0,y0,m):
    for y,r in enumerate(sprite):
        for x,ch in enumerate(r):
            if ch!='.' and 0<=y+y0<len(g) and 0<=x+x0<len(g[0]): g[y+y0][x+x0]=m.get(ch,ch)
def pet(sp,c,paws=True,full=True):
    h,g=head(sp,c)
    if full:
        b=[[None]*len(h[0]) for _ in h]
        for y,r in enumerate(g):
            for x,v in enumerate(r):
                if v: b[y+4][x+6]=v
        h=b
    outline(h)
    if paws:
        fur={'cat':'f','dog':'w','ferret':'d'}[sp]; pad={'cat':'p','dog':'r','ferret':'p'}[sp]
        X,Y={'cat':((17,23),(33,23)),'dog':((17,21),(33,21)),'ferret':((33,22),(43,22))}[sp][0:2] and ({'cat':(16,34),'dog':(16,34),'ferret':(33,44)}[sp],{'cat':23,'dog':20 if c not in('husky','redShiba','blackShiba','corgi') else 22,'ferret':22}[sp])
        for x in X: paste(h,PAW,x,Y,{'f':fur,'p':pad})
    return h
def draw(g,pal,cell):
    im=Image.new('RGBA',(len(g[0]),len(g)))
    for y,r in enumerate(g):
        for x,ch in enumerate(r):
            if ch: v=pal.get(ch,'#ff00ff'); im.putpixel((x,y),tuple(int(v[k:k+2],16) for k in(1,3,5))+(255,))
    return im.resize((round(len(g[0])*cell),round(len(g)*cell)),0)
if __name__=='__main__':
    bg=Image.open(S+'ui.png').convert('RGBA')
    out=Image.new('RGB',(390*2*2+20,844*2-700),(20,20,20))
    for n,smooth in enumerate((False,True)):
        b=bg.resize((780,1688),0)
        K=5*2
        for (sp,c,cx,by) in (('cat','orange',95,0),('dog','brown',300,0),):
            g=pet(sp,c); im=draw(epx(g) if smooth else g,L[(sp,c)]['pal'],K/2 if smooth else K)
            b.alpha_composite(im,(int(cx*2-32*K),1688-int(37*K)))
        out.paste(b.convert('RGB').crop((0,700,780,1688)),(n*800,0))
    out.save(S+'mock.png')
