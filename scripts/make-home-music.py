"""Composes and renders assets/sem-studio-home.mp3, the 104-second loop heard from the home scene on.
Everything is synthesised here; no samples. Needs numpy and ffmpeg: python3 scripts/make-home-music.py"""
import os, subprocess, tempfile, wave
import numpy as np
SR=44100; LEAD_IN=8; LOOP=LEAD_IN+96; N=LOOP*SR; rng=np.random.default_rng(23)
NAMES='C C# D D# E F F# G G# A A# B'.split()
hz=lambda n:440*2**((NAMES.index(n[:-1])+12*(int(n[-1])+1)-69)/12)
mixb={k:np.zeros((N,2)) for k in('pad','sub','key','lead','dust','air')}
def put(bus,t,x,pan=0.,g=1.):       # everything wraps round, so the loop has no seam
    if x.ndim==1: x=x[:,None]*np.array([np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)])*1.414
    i=np.arange(len(x)); np.add.at(mixb[bus],(i+int(t*SR))%N,x*g)
smooth=lambda u:.5-.5*np.cos(np.pi*np.clip(u,0,1))
def swell(sec,up,down):
    t=np.arange(int(sec*SR))/SR; return smooth(t/up)*smooth((sec-t)/down)
def steady(x,win=.45):   # held notes made of noise drift in level by themselves; hold them even, so nothing seems to drop out
    n=int(win*SR); w=np.hanning(n); w/=w.sum(); p=(x**2).mean(1); L=len(p)+n; e=np.sqrt(np.maximum(1e-12,np.fft.irfft(np.fft.rfft(p,L)*np.fft.rfft(w,L),L)[n//2:n//2+len(p)])); m=np.median(e)
    return x*((m/np.clip(e,.12*m,8*m))**.92)[:,None]
def padnote(f,sec,bright,cents=22):   # PADsynth: every harmonic a narrow band of noise, so it shimmers by itself
    n=int(sec*SR); fr=np.fft.rfftfreq(n,1/SR); a=np.zeros(len(fr))
    for h in range(1,24):
        c=f*h
        if c>7000: break
        w=c*(2**(cents/1200)-1)*h**.15+.12; lo,hi=np.searchsorted(fr,[c-5*w,c+5*w])
        amp=h**-1.25/(1+(c/bright)**3)*(1 if h%2 else .72); a[lo:hi]+=amp/np.sqrt(w)*np.exp(-.5*((fr[lo:hi]-c)/w)**2)
    out=np.stack([np.fft.irfft(a*np.exp(2j*np.pi*rng.random(len(fr))),n) for _ in(0,1)],1); m=out.mean(1,keepdims=True); out=m+.85*(out-m); out=steady(out); return out/np.sqrt((out**2).mean())
def key(f,vel,sec=5.5,stop=None):               # a soft, felted tone: fundamental, a little octave, a quick wooden touch
    t=np.arange(int(sec*SR))/SR; d=1.9*(330/f)**.35; x=np.sin(2*np.pi*f*t+.55*vel*np.exp(-t/.28)*np.sin(2*np.pi*f*2*t))*np.exp(-t/d)
    x+=.20*np.sin(2*np.pi*f*1.0018*t+.7)*np.exp(-t/(d*1.4))+.13*vel*np.sin(2*np.pi*f*2.001*t)*np.exp(-t/(d*.45))+.035*vel*np.sin(2*np.pi*f*3.98*t)*np.exp(-t/.10)
    th=rng.normal(size=len(t)); th=np.convolve(th,np.hanning(61)/30,'same')*np.exp(-t/.022)*.05*vel
    if stop: x=x*np.where(t<stop,1,np.exp(-np.maximum(0,t-stop)/.11))   # let go as the next note is touched
    return (x+th)*np.minimum(1,t/.009)*smooth((sec-t)/.8)*vel
def lead(notes):                      # one breathy line that slides between long notes
    end=notes[-1][0]+notes[-1][2]+2.5; t=np.arange(int(end*SR))/SR; lf=np.full(len(t),np.log2(hz(notes[0][1]))); a=np.zeros(len(t))
    for s,n,l in notes:
        i=int(s*SR); lf[i:]=np.log2(hz(n)); a+=smooth((t-s)/1.1)*smooth((s+l+1.0-t)/1.6)
    k=int(.16*SR); w=np.hanning(k); lf=np.convolve(np.pad(lf,(k,k),'edge'),w/w.sum(),'same')[k:-k]
    lf+=.0022*np.sin(2*np.pi*4.3*t)*smooth((t%4-1.2)/2)+.0012*np.sin(2*np.pi*.31*t); ph=2*np.pi*np.cumsum(2**lf)/SR; a=np.minimum(a,1)
    br=rng.normal(size=len(t)); F=np.fft.rfft(br); f=np.fft.rfftfreq(len(t),1/SR); br=np.fft.irfft(F*np.exp(-.5*((f-1150)/520)**2),len(t)); br/=br.std()
    return (np.sin(ph)+.16*np.sin(2*ph+.4)+.05*np.sin(3*ph))*a*(.93+.07*np.sin(2*np.pi*.23*t))+.028*br*a

CH=[ # eight seconds each, voiced open with nothing rubbing
 dict(b='A1',p=['A2','E3','A3','C#4'],arp=['A3','E4','C#5','E4']),
 dict(b='F#1',p=['F#2','C#3','A3','E4'],arp=['F#3','C#4','A4','C#4']),
 dict(b='D2',p=['D3','A3','E4','F#4'],arp=['D3','A3','F#4','A3']),
 dict(b='E2',p=['E3','B3','F#4'],arp=['E3','B3','E4','B3'])]
for cyc in range(3):
    for k,c in enumerate(CH):
        s=LEAD_IN+cyc*32+k*8; bright=[620,1050,760][cyc]; g=[.86,1.,.9][cyc]
        for j,n in enumerate(c['p']): put('pad',s-1.3,padnote(hz(n),10.6,bright)*(swell(10.6,2.2,2.2)**.62)[:,None],g=g*[1,.8,.6,.45][j])
        t=np.arange(int(8.4*SR))/SR; f=hz(c['b']); put('sub',s-.1,(np.sin(2*np.pi*f*t)+.22*np.sin(4*np.pi*f*t))*swell(8.4,.7,.7),g=[.75,1,.8][cyc])
# The tune: a falling question, then its answer, never in a hurry.
# Eight seconds of the home chord alone, so the music has fully arrived before the tune begins.
for n,g_ in (('A2',.95),('E3',.8),('A3',.6),('E4',.36)): put('pad',-.9,padnote(hz(n),10.4,560)*(swell(10.4,2.0,2.4)**.62)[:,None],g=g_)
t=np.arange(int(8.4*SR))/SR; put('sub',-.1,(np.sin(2*np.pi*hz('A1')*t)+.22*np.sin(4*np.pi*hz('A1')*t))*swell(8.4,1.4,1.1),g=.75)
# One idea throughout: three notes coming down, in the same place of every chord, then room.
M=lambda n,v=(.58,.46,.52): list(zip((1.0,2.5,4.0),n,v))
A=[M(('E5','C#5','B4')),M(('C#5','A4','E4')),M(('F#5','E5','C#5')),M(('B4','F#4','B4'),(.5,.36,.44))]
B=[M(('E5','C#5','B4')),M(('A5','E5','C#5')),M(('F#5','A5','E5')),M(('E5','C#5','B4'),(.5,.4,.46))]
for cyc,part in enumerate((A,B)):
    for k,phrase in enumerate(part):
        for q,(s_,n,v) in enumerate(phrase):
            gap=phrase[q+1][0]-s_ if q<2 else None
            put('key',LEAD_IN+cyc*32+k*8+s_,key(hz(n),v,stop=gap and gap-.04),pan=.08)
            put('key',LEAD_IN+cyc*32+k*8+s_+.75,key(hz(n),v*.16,3.0,stop=gap and gap-.79),pan=.6)   # a faint echo in the space between, gone before the next
for k,c in enumerate(CH):             # the hand underneath plays only where the tune is resting
    for i,n in enumerate(c['arp']): put('key',LEAD_IN+32+k*8+5+i*.75,key(hz(n),.24-.02*i,3.6),pan=-.3)
put('lead',LEAD_IN+64,lead([(1.0,'C#5',5.2),(9.0,'A4',5.2),(17.0,'C#5',2.6),(20.0,'A4',3.0),(25.0,'B4',3.8)]),pan=0,g=.30)
scale=[hz(n+o) for o in'56' for n in('A','B','C#','E','F#')]
t=0
while t<LOOP:                         # grains of light, thicker where the music opens
    dens=[2.6,1.3,2.2][int(max(0,t-LEAD_IN)//32)%3]; t+=rng.exponential(dens); f=scale[rng.integers(len(scale))]*(2 if rng.random()<.25 else 1); L=int(.5*SR); u=np.arange(L)/SR
    if f<5200: put('dust',t,np.sin(2*np.pi*f*u)*np.exp(-u/.09)*np.minimum(1,u/.004),pan=rng.uniform(-.95,.95),g=rng.uniform(.15,1)**1.6)
x=rng.normal(size=(N,2)); F=np.fft.rfft(x,axis=0); f=np.fft.rfftfreq(N,1/SR)[:,None]; air=np.fft.irfft(F*(f/(f+180))/(1+(f/750)**2),N,axis=0); air/=air.std()
T=np.arange(N)/SR; wave_=(.5+.5*np.sin(2*np.pi*T/(LOOP/9)-1.4))**2.2; mixb['air']=air*(.18+.82*wave_)[:,None]   # a far shore, nine breaths a loop

def room(x,sec,dark,pre=.02):
    n=int(sec*SR); t=np.arange(n)/SR; ir=np.zeros((N,2)); h=rng.normal(size=(n,2))*(np.exp(-6.9*t/sec)*np.minimum(1,t/.045))[:,None]; Fh=np.fft.rfft(h,axis=0); ff=np.fft.rfftfreq(n,1/SR)[:,None]; h=np.fft.irfft(Fh/(1+(ff/dark)**2)*(ff**2/(ff**2+260**2)),n,axis=0); i=int(pre*SR); ir[i:i+n]=h/np.sqrt((h**2).sum(0))
    return np.fft.irfft(np.fft.rfft(x,axis=0)*np.fft.rfft(ir,axis=0),N,axis=0)
db=lambda v:10**(v/20)
norm=lambda x:x/np.sqrt((x**2).mean())
lv=dict(pad=-24.0,sub=-29.5,key=-27.0,lead=-31.5,dust=-45,air=-43)
dry={k:norm(v)*db(lv[k]) for k,v in mixb.items()}
send=dry['pad']*.35+dry['key']*.72+dry['lead']*1.2+dry['dust']*2.2
y=dry['pad']+dry['sub']+dry['key']*.62+dry['lead']*.55+dry['dust']*.5+dry['air']+room(send,4.6,2600)*.50
breath=1+.05*np.sin(2*np.pi*T/8-1.57); y*=breath[:,None]
F=np.fft.rfft(y,axis=0); y=np.fft.irfft(F*(f/np.sqrt(f**2+32**2))*(1/np.sqrt(1+(f/9500)**4))*(1-.26*np.exp(-.5*(np.log2(np.maximum(f,1)/260)/.7)**2)),N,axis=0)
m=y.mean(1,keepdims=True); sd=y-m; sd=np.fft.irfft(np.fft.rfft(sd,axis=0)*(f**2/(f**2+170**2)),N,axis=0); y=m+sd   # lows stay in the middle
y*=db(-5.3)   # no limiter: the loudest moment is far below full scale
def save(n,x):
    w=wave.open(n,'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x,-1,1)*32767+rng.uniform(-.5,.5,x.shape)).round().astype('<i2').tobytes()); w.close()
with tempfile.TemporaryDirectory() as folder:
    path=os.path.join(folder,'loop.wav'); save(path,y)
    subprocess.run(['ffmpeg','-v','error','-y','-i',path,'-c:a','libmp3lame','-b:a','144k','assets/sem-studio-home.mp3'],check=True)
