import random, statistics as st, sys
BELL={1:3,2:2,3:1}
class Ladder:
    def __init__(s,C,R,cap,rng):
        s.C,s.R,s.cap,s.rng=C,R,cap,rng; s.rungs={}; s.order=[]
        ranks=list(range(1,C+1)); rng.shuffle(ranks); s.slot_rank=ranks
    def legal(s,r,c): return (r,c) not in s.rungs and (r,c-1) not in s.rungs and (r,c+1) not in s.rungs
    def legal_slots(s): return [(r,c) for r in range(s.R) for c in range(s.C-1) if s.legal(r,c)]
    def trace(s,a,rungs=None):
        g=s.rungs if rungs is None else rungs; p=a; turns=0
        for r in range(s.R):
            if (r,p) in g: p+=1; turns+=1
            elif (r,p-1) in g: p-=1; turns+=1
        return p,turns
    def ranks(s,rungs=None): return [s.slot_rank[s.trace(a,rungs)[0]] for a in range(s.C)]
    def after(s,slot):
        g=dict(s.rungs); g[slot]=1
        if s.cap and len(s.order)+1>s.cap: g.pop(s.order[0],None)
        return g
    def add(s,slot):
        s.rungs[slot]=1; s.order.append(slot)
        if s.cap and len(s.order)>s.cap: old=s.order.pop(0); s.rungs.pop(old,None)
def run(C,R,cap,N,K0,days,seed,p_smart=0.7,p_band=0.5):
    rng=random.Random(seed); M=dict(legal=[],gold_slots=[],gold_ok=0,smart=0,improve_ok=0,lead_changes=[],turns=[],full=0,swap_ok=0,swap_n=0,
        fin_by_hour={h:[] for h in range(24)}, bell_by_hour={h:[] for h in range(24)}, band_fin=[],rand_fin=[],first_bell_gold=0,team_bell_spread=[])
    for d in range(days):
        L=Ladder(C,R,cap,rng)
        for _ in range(K0):
            ls=L.legal_slots()
            if ls: L.add(rng.choice(ls))
        arr=sorted((rng.uniform(0,24),i) for i in range(N)); ai=0
        team_pts=[0]*C; riders=[]; lead=None; changes=0
        for h in range(1,25):
            while ai<N and arr[ai][0]<h:
                t,_=arr[ai]; ai+=1
                rk=L.ranks(); band=rng.random()<p_band
                a=max(range(C),key=lambda x:(team_pts[x],-rk[x])) if band else rng.randrange(C)
                ls=L.legal_slots()
                if not ls: M['full']+=1; riders.append((a,t,band)); continue
                if rng.random()<p_smart:
                    M['smart']+=1; M['legal'].append(len(ls))
                    sc=[(L.ranks(L.after(x))[a],x) for x in ls]
                    best=min(s for s,_ in sc); gs=sum(1 for s,_ in sc if s==1)
                    M['gold_slots'].append(gs); M['gold_ok']+= (gs>0) ; M['improve_ok']+= (best<rk[a]) or rk[a]==1
                    slot=rng.choice([x for s,x in sc if s==best])
                else: slot=rng.choice(ls)
                if not cap or len(L.order)<cap:
                    b=[L.trace(x)[0] for x in range(C)]; g=dict(L.rungs); g[slot]=1; a2=[L.trace(x,g)[0] for x in range(C)]
                    diff=[x for x in range(C) if b[x]!=a2[x]]; M['swap_n']+=1; M['swap_ok']+= (len(diff)==2 and b[diff[0]]==a2[diff[1]])
                L.add(slot); riders.append((a,t,band))
                nl=L.ranks().index(1)
                if lead is not None and nl!=lead: changes+=1
                lead=nl
            ls=L.legal_slots()
            if ls: L.add(rng.choice(ls))           # goblin rung each hour
            rk=L.ranks(); nl=rk.index(1)
            if lead is not None and nl!=lead: changes+=1
            lead=nl
            for a in range(C): team_pts[a]+=BELL.get(rk[a],0)
            hist=getattr(L,'hist',[]); hist.append(list(team_pts)); L.hist=hist
        for a in range(C): M['turns'].append(L.trace(a)[1])
        order=sorted(range(C),key=lambda x:-team_pts[x]); frank={a:i+1 for i,a in enumerate(order)}
        FIN={1:5,2:3,3:2}
        for a,t,band in riders:
            h=int(t); fp=FIN.get(frank[a],1 if frank[a]<C else 0)
            M['fin_by_hour'][h].append(fp)
            before=L.hist[h-1][a] if h>0 else 0
            M['bell_by_hour'][h].append(team_pts[a]-before)
            (M['band_fin'] if band else M['rand_fin']).append(fp)
        M['lead_changes'].append(changes); M['team_bell_spread'].append(max(team_pts)-min(team_pts))
    m=lambda x: round(st.mean(x),2) if x else None
    early=[v for h in range(0,8) for v in M['fin_by_hour'][h]]; late=[v for h in range(16,24) for v in M['fin_by_hour'][h]]
    be=[v for h in range(0,8) for v in M['bell_by_hour'][h]]; bl=[v for h in range(16,24) for v in M['bell_by_hour'][h]]
    return dict(C=C,R=R,cap=cap,N=N,legal=m(M['legal']),gold_slots=m(M['gold_slots']),
        p_gold=round(M['gold_ok']/max(1,M['smart']),2),p_improve=round(M['improve_ok']/max(1,M['smart']),2),
        lead_chg=m(M['lead_changes']),turns=m(M['turns']),full=M['full'],
        swap=f"{M['swap_ok']}/{M['swap_n']}",finA_early=m(early),finA_late=m(late),bellB_early=m(be),bellB_late=m(bl),
        band=m(M['band_fin']),rand=m(M['rand_fin']))
cols=['C','R','cap','N','legal','gold_slots','p_gold','p_improve','lead_chg','turns','full','swap','finA_early','finA_late','bellB_early','bellB_late','band','rand']
print(' '.join(f'{c:>10}' for c in cols))
cfgs=[]
for C in (5,6,7):
    for R,cap in ((10,16),(12,20),(14,24),(16,28),(14,None)):
        for N in (5,40,150):
            cfgs.append((C,R,cap,N))
for C,R,cap,N in cfgs:
    if C!=6 and (N!=40 or cap is None): continue
    r=run(C,R,cap,N,K0=max(6,R//2+2),days=150,seed=42+C*100+R*7+N)
    print(' '.join(f'{str(r[c]):>10}' for c in cols))
