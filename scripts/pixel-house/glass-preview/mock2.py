import sys; sys.path.insert(0,'/tmp/claude-0/s/811362801077/scratchpad')
from mock import *
PAW=["..oooooo..",".offffffo.","offpffpffo","ofpffffpfo","offfppfffo"[:4]+"ppfffo"[:6],"offppppffo","offppppffo",".offffffo.","..oooooo.."]
PRICK=('husky','redShiba','blackShiba','corgi')
# 臉的中心欄、下巴那一列、手離中心多遠
def info(sp,c):
    if sp=='cat': return 26,21,11
    if sp=='ferret': return 43,18,8
    return 27,(16 if c not in PRICK else 19 if c=='corgi' else 17),11
def body(sp,c):
    """胸口＋肩膀：接在頭下面，前腳舉起來了所以下面沒有腳"""
    cx,chin,_=info(sp,c)
    side,chest={'cat':('b','w'),'ferret':('s','w'),'dog':({'beagle':'b','pug':'d'}.get(c,'s'),'w')}[sp]
    if sp=='ferret': side='s' ; chest='l'
    return cx,chin,side,chest
def pet2(sp,c,face='open'):
    h,g0=head(sp,c); W=len(h[0]); H=len(h); cx,chin,side,chest=body(sp,c); off=info(sp,c)[2]
    b=[[None]*W for _ in range(H)]
    half={'cat':10,'dog':10,'ferret':7}[sp]
    for y in range(chin-3,H-4):
        w=half-3+[0,1,2,3,3,4,4,4,5][min(8,max(0,y-chin))]
        for x in range(cx-w,cx+w+1): b[y+4][x+6]=chest if abs(x-cx)<[8,8,8,7.5,7,7,6.5,6,6][min(8,max(0,y-chin))]*half/10 else side
    outline(b)
    hh=[r[:] for r in h]; d=0
    if sp=='cat' : ex=((21,14,3),(30,14,3)) 
    elif sp=='ferret': ex=((40,12,3),)
    else:
        d=9 if c not in PRICK else 12 if c=='corgi' else 10; ex=((24,d,2),(32,d,2))
    if face=='happy':
        for (x,y,w) in ex:
            l=x-1+(1 if sp=='dog' and x>27 else 0); n=w+2
            for j in range(3):
                side_=hh[y+4+j][x+6-1] if x<27 else hh[y+4+j][x+6-1]
                for i in range(w): hh[y+4+j][x+6+i]=side_ if side_ not in(None,'o') else 'w'
            if sp=='dog': hh[y+4][x+6-1 if x<27 else x+6-1]=hh[y+4][x+6-1]
            for i in range(n): hh[y+4+(2 if i in(0,n-1) else 1)][l+6+i]='o'
    # 狗：嘴角往上（ω），小小的鼻子
    if sp=='dog':
        m='m' if c=='pug' else 'w'; my=max(y for y in range(8,chin) for x in range(27,33) if g0[y][x]=='o' and g0[y][x-1] not in(None,) and y<chin-1)
        for y in range(my-2,my+1):
            for x in range(27,34):
                if hh[y+4][x+6] in('o','r') and not(x>31 and hh[y+4][x+6]=='r'): 
                    if y>d+1: hh[y+4][x+6]=m
        for x,y in((29,my-2),(30,my-2),(27,my-1),(28,my),(29,my-1),(30,my-1),(31,my),(32,my-1)): hh[y+4][x+6]='o'
    outline(hh)
    for y in range(H):
        for x in range(W):
            if hh[y][x]: b[y][x]=hh[y][x]
    fur={'cat':'f','dog':'w','ferret':'d'}[sp]; pad={'cat':'p','dog':'r','ferret':'p'}[sp]
    for sgn in(-1,1): paste(b,PAW,cx+6+sgn*off-(5 if sgn<0 else 4),chin+4-1,{'f':fur,'p':pad})
    return b
def put(b,sp,c,cx,bottom,K,face='open'):
    """bottom：畫面下緣對到圖的第幾列（下巴下面幾列）"""
    g=pet2(sp,c,face); im=draw(epx(g),L[(sp,c)]['pal'],K/2); x,chin,_=info(sp,c)
    b.alpha_composite(im,(max(0,int(cx-(x+6.5)*K)),int(b.size[1]-(chin+4+bottom)*K))) if int(cx-(x+6.5)*K)>=0 else b.alpha_composite(im.crop((-int(cx-(x+6.5)*K),0,im.size[0],im.size[1])),(0,int(b.size[1]-(chin+4+bottom)*K)))
if __name__=='__main__':
    bg=Image.open(S+'ui.png').convert('RGBA')
    a=bg.resize((780,1688),0)
    put(a,'dog','brown',580,13,11,'happy'); put(a,'cat','orange',210,11,11)
    b=bg.resize((780,1688),0)
    put(b,'dog','redShiba',610,20,10,'happy'); put(b,'cat','gray',165,21,10,'happy'); put(b,'ferret','sable',390,9,10)
    o=Image.new('RGB',(1580,1688),(20,20,20)); o.paste(a.convert('RGB'),(0,0)); o.paste(b.convert('RGB'),(800,0)); o.save(S+'mock-a.png'); o.crop((0,900,1580,1688)).save(S+'mock-crop.png')
    keys=[k for k in L]; cols=7; K=8; cw,ch=36*K,36*K; sh=Image.new('RGBA',(cw*cols,ch*((len(keys)+cols-1)//cols)),(203,150,104,255))
    for i,(sp,c) in enumerate(keys):
        t=Image.new('RGBA',(cw,ch)); put(t,sp,c,cw//2,11,K); sh.alpha_composite(t,((i%cols)*cw,(i//cols)*ch))
    sh.convert('RGB').save(S+'mock-all.png')
