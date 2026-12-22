# Adopted rules: dealt animal, one rung, rope wear (FIFO cap), stars vs par. Random sample, not a proof.
import random, statistics as st
def trace(g,R,a):
    p=a
    for r in range(R):
        if (r,p) in g: p+=1
        elif (r,p-1) in g: p-=1
    return p
def run(C,R,cap,N,days,seed,p_smart=0.7):
    rng=random.Random(seed); share=[];legal_n=[];noimp=0;moves=0;worse_share=[];gain=[];rand3=[];rand_star=[];smart_star=[];par_hist={}
    for d in range(days):
        slot_rank=list(range(1,C+1)); rng.shuffle(slot_rank); g={}; order=[]
        def legal(): return [(r,c) for r in range(R) for c in range(C-1) if (r,c) not in g and (r,c-1) not in g and (r,c+1) not in g]
        def add(s):
            g[s]=1; order.append(s)
            if len(order)>cap: g.pop(order.pop(0),None)
        def after(s):
            h=dict(g); h[s]=1
            if len(order)+1>cap: h.pop(order[0],None)
            return h
        for _ in range(R//2+2): add(rng.choice(legal()))
        events=sorted([(rng.uniform(0,24),'p') for _ in range(N)]+[(h,'g') for h in range(1,25)])
        for t,kind in events:
            ls=legal()
            if not ls: continue
            if kind=='g': add(rng.choice(ls)); continue
            a=rng.randrange(C); cur=slot_rank[trace(g,R,a)]
            res=[(slot_rank[trace(after(s),R,a)],s) for s in ls]
            par=min(r for r,_ in res); hit=[s for r,s in res if r==par]
            moves+=1; legal_n.append(len(ls)); share.append(len(hit)/len(ls)); par_hist[par]=par_hist.get(par,0)+1
            noimp+= (par>=cur); worse_share.append(sum(1 for r,_ in res if r>cur)/len(ls)); gain.append(cur-par)
            star=lambda r: 3 if r==par else (2 if r==par+1 else 1)
            rand_star.append(st.mean(star(r) for r,_ in res))
            if rng.random()<p_smart: s=rng.choice(hit); smart_star.append(3)
            else: s=rng.choice(ls)
            add(s)
    tot=sum(par_hist.values())
    return dict(C=C,R=R,cap=cap,N=N,moves=moves,legal=round(st.mean(legal_n),1),par_share=round(st.mean(share),2),
        par_share_p10=round(sorted(share)[len(share)//10],2),par_share_p90=round(sorted(share)[9*len(share)//10],2),
        no_improve=round(noimp/moves,2),worse_share=round(st.mean(worse_share),2),avg_gain=round(st.mean(gain),2),
        blind_avg_stars=round(st.mean(rand_star),2),par_is_gold=round(par_hist.get(1,0)/tot,2))
for cfg in [(6,14,24,5),(6,14,24,40),(6,14,24,150),(6,12,20,40)]:
    print(run(*cfg,days=200,seed=7+cfg[1]*3+cfg[3]))
