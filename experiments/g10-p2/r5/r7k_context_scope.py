"""Finite support check only; no linguistic inference or quality claim."""
from itertools import product

def check():
    n=4
    cases=false_intersection=0
    for true in range(n):
        contain=[s for s in range(1,1<<n) if s & (1<<true)]
        for a in product((0,1),repeat=n):
            def safe(s):
                return bool(s&(1<<true)) and all(a[i]==a[true] for i in range(n) if s&(1<<i))
            for c1,c2,u in product(contain,repeat=3):
                individual=safe(c1&u) and safe(c2&u)
                assert individual==safe((c1|c2)&u)
                if individual:
                    assert safe((c1&c2)&u)
                false_intersection+=safe((c1&c2)&u) and not individual
                cases+=1
    assert cases==32768 and false_intersection==9424
    return dict(cases=cases,false_intersection_passes=false_intersection)
if __name__=="__main__":
    print(check())

