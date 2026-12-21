import numpy as np, sys, json, wave
SR=44100
dur=float(sys.argv[1]); marks=json.loads(sys.argv[2]) if len(sys.argv)>2 else {}
N=int(SR*(dur+2)); L=np.zeros(N); S=np.zeros(N)
hz=lambda m:440*2**((m-69)/12)
def bell(buf,t,m,vel,length=1.6):
    i=int(t*SR); n=int(length*SR)
    if i>=N: return
    n=min(n,N-i); tt=np.arange(n)/SR
    env=np.minimum(tt/0.004,1)*np.exp(-tt*np.log(600)/length)
    f=hz(m); sig=np.sin(2*np.pi*f*tt)+0.28*np.sin(2*np.pi*2*f*tt)+0.08*np.sin(2*np.pi*3.01*f*tt)
    buf[i:i+n]+=0.5*vel*env*sig
rng=np.random.default_rng(1)
def jingle(buf,t,vel):
    i=int(t*SR); n=int(0.18*SR)
    if i+n>=N: return
    tt=np.arange(n)/SR; x=rng.standard_normal(n)
    # 대역 통과 근사: 고역 강조
    x=np.diff(np.concatenate([[0],x])); env=np.exp(-tt*30)
    buf[i:i+n]+=vel*0.3*env*x
BEAT=0.5; BAR=3
CH=[[48,55,64],[45,52,60],[41,48,57],[43,50,59],[48,55,64],[40,47,55],[41,48,57],[48,55,64]]
MEL=[(0,0,76),(0,1,79),(0,2,76),(1,0,72),(1,1.5,74),(1,2,76),(2,0,77),(2,1,76),(2,2,74),(3,0,71),(3,1,74),(3,2,79),(4,0,76),(4,1,79),(4,2,84),(5,0,83),(5,1,79),(5,2,76),(6,0,77),(6,1,76),(6,2,74),(6,2.5,71),(7,0,72)]
loop=len(CH)*BAR*BEAT; t0=0.15
while t0<dur+1:
    for bar,c in enumerate(CH):
        tb=t0+bar*BAR*BEAT
        bell(L,tb,c[0],0.5,2.2); bell(L,tb+BEAT,c[1],0.22); bell(L,tb+2*BEAT,c[2],0.2)
    for bar,beat,m in MEL: bell(L,t0+(bar*BAR+beat)*BEAT,m,0.62,1.9)
    for i in range(4): jingle(L,t0+7*BAR*BEAT+i*0.25,0.12)
    t0+=loop
fps=30
def at(k,off=0): return marks[k]/fps+off if k in marks else None
# 효과음
for k,off in [('sent',0.0),('end',-1.0)]:
    t=at(k,off)
    if t: [bell(S,t+i*0.07,m,0.35,1.2) for i,m in enumerate([88,91,95])]
if at('crack'):
    t=at('crack',0.25)
    for d,_ in [(0,0),(0.05,0)]:
        i=int((t+d)*SR); n=int(0.08*SR); tt=np.arange(n)/SR
        S[i:i+n]+=0.5*np.exp(-tt*60)*rng.standard_normal(n)*0.6
if at('dingf'): t=at('dingf'); bell(S,t,88,0.9,2.4); bell(S,t+0.02,95,0.3,1.6)
mix=L*0.16+S*0.32
# 간단한 잔향
ir=rng.standard_normal(int(1.6*SR))*(1-np.arange(int(1.6*SR))/(1.6*SR))**3
M=len(mix)+len(ir); F=1<<int(np.ceil(np.log2(M)))
wet=np.fft.irfft(np.fft.rfft(mix,F)*np.fft.rfft(ir*0.02,F),F)[:N]
out=mix+wet*0.28
out=out[:int(SR*dur)]
fade=int(SR*1.0); out[-fade:]*=np.linspace(1,0,fade)
out=out/np.max(np.abs(out))*0.85
with wave.open('music.wav','wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out*32767).astype(np.int16).tobytes())
print('ok',dur)
