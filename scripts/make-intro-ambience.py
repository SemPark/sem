"""Makes assets/intro-ambient-sfx.mp3 from the CC0 excerpts kept beside it. Needs numpy and ffmpeg.
Run from the project folder: python3 scripts/make-intro-ambience.py, then copy the printed places to intro-sound.js."""
import json, os, subprocess, tempfile, wave
import numpy as np
SR=44100; rng=np.random.default_rng(11)
def load(name,start,length):
    raw=subprocess.run(['ffmpeg','-v','error','-i',f'assets/{name}.mp3','-ar',str(SR),'-ac','2','-f','s16le','-'],capture_output=True,check=True).stdout
    return np.frombuffer(raw,'<i2').reshape(-1,2)[int(start*SR):int((start+length)*SR)]/32768.
    w=wave.open(n+'.wav'); x=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2)/32768.; return x[int(a*SR):int((a+l)*SR)]
PAD=load('intro-space-sfx',19.05,2.6)      # Simonus18 / reacthor: the relaxing synth note and Cosmos
PAD2=load('intro-space-sfx',28.85,3.0)
WIND=load('intro-cinematic-sfx',17.85,2.6) # EpicSoundEffects: calm whoosh
SAND=load('intro-cinematic-sfx',2.42,1.2)  # martinimeniscus: sand poured on wood
hz=lambda n:440*2**(('C C# D D# E F F# G G# A A# B'.split().index(n[:-1])+12*(int(n[-1])+1)-69)/12)
def steady(x,win=.45):   # held notes made of noise drift in level by themselves; hold them even, so nothing seems to drop out
    n=int(win*SR); w=np.hanning(n); w/=w.sum(); p=(x**2).mean(1); L=len(p)+n; e=np.sqrt(np.maximum(1e-12,np.fft.irfft(np.fft.rfft(p,L)*np.fft.rfft(w,L),L)[n//2:n//2+len(p)])); m=np.median(e)
    return x*((m/np.clip(e,.12*m,8*m))**.92)[:,None]
def stretch(src,secs,notes=None,width=.16,tilt=1.0,lo=60,hi=9000,win=32768):
    # Very long time stretch: overlapping windows with free phases, so nothing of the source's attack is left.
    # With notes, only what rings with them is kept.
    n=int(secs*SR); hop=win//4; out=np.zeros((n+win*2,2)); w=np.hanning(win)[:,None]; f=np.fft.rfftfreq(win,1/SR)[:,None]
    src=np.pad(src,((win//2,win//2),(0,0)),'reflect') if len(src)>win//2 else np.pad(src,((win,win),(0,0)),'wrap')
    gate=1/(1+(lo/np.maximum(f,1))**4)/(1+(f/hi)**4)
    if notes:
        g=np.zeros_like(f)
        for nn,amp in notes:
            for h in range(1,7):
                c=hz(nn)*h
                if c<hi*1.5: g+=amp*h**(-1.35*tilt)*np.exp(-.5*(12*np.log2(np.maximum(f,1)/c)/width)**2)
        gate=gate*g
    steps=range(0,n+win,hop); N=len(list(steps))
    env=np.abs(np.fft.rfft(src[:win]*w[:len(src[:win])] if len(src)>=win else np.pad(src,((0,win-len(src)),(0,0)))*w,axis=0))
    for k,p in enumerate(steps):
        a=int((len(src)-win)*k/max(1,N-1)); m=np.abs(np.fft.rfft(src[a:a+win]*w,axis=0))
        if notes: # an even breath of the source's own spectrum, so weak bands still ring
            kern=np.ones(401)/401; m=np.stack([.35*m[:,c]+.65*np.convolve(m[:,c],kern,'same') for c in(0,1)],1); m/=np.sqrt((np.convolve(m.mean(1),np.ones(1201)/1201,'same')**2+1e-12))[:,None]
        ph=np.exp(1j*rng.uniform(0,2*np.pi,m.shape)); out[p:p+win]+=np.fft.irfft(m*gate*ph,win,axis=0)*w
    o=out[win//2:win//2+n]; o=steady(o) if notes else o; return o/ (np.sqrt((o**2).mean())+1e-9)
def env(secs,up,hold,power=1.6):
    t=np.arange(int(secs*SR))/SR; a=np.clip(t/up,0,1); a=.5-.5*np.cos(np.pi*a); d=np.clip((t-up-hold)/(secs-up-hold),0,1); return (a*(.5+.5*np.cos(np.pi*d))**power)[:,None]
def verb(x,secs=3.6,wet=.5,dark=2600):
    n=int(secs*SR); t=np.arange(n)/SR; ir=rng.normal(size=(n,2))*np.exp(-6.2*t/secs)[:,None]*np.minimum(1,t/.03)[:,None]
    F=np.fft.rfft(ir,axis=0); f=np.fft.rfftfreq(n,1/SR)[:,None]; ir=np.fft.irfft(F/(1+(f/dark)**2)*(f>90),n,axis=0); ir/=np.sqrt((ir**2).sum(0))
    L=len(x)+n; X=np.fft.rfft(x,L,axis=0)*np.fft.rfft(ir,L,axis=0); y=np.fft.irfft(X,L,axis=0); y=y*wet; y[:len(x)]+=x*(1-wet); return y
def level(x,db): # loudest 400 ms
    H=int(.4*SR); e=np.convolve((x**2).mean(1),np.ones(H)/H,'same').max(); return x*10**((db+3)/20)/np.sqrt(e)
def end(x,secs):
    x=x[:int(secs*SR)].copy(); k=int(min(1.5,secs*.4)*SR); x[-k:]*=(.5+.5*np.cos(np.linspace(0,np.pi,k)))[:,None]; return x
cues={}
cues['open']=end(level(verb(stretch(PAD,5,[('F#2',.9),('C#3',.8),('F#3',.6),('A3',.35)])*env(5,1.1,.4)),-27),6.5)
LEAD=1.7
for k,ch in enumerate([[('F#3',1),('C#4',.8),('E4',.35)],[('F#3',.8),('A3',.8),('C#4',.7),('B4',.18)],[('A3',.9),('E4',.7),('B4',.25)],[('D3',1),('A3',.8),('F#4',.45)]]):
    tone=stretch(PAD2 if k%2 else PAD,4.6,ch)*env(4.6,LEAD,.1); air=stretch(WIND,4.6,lo=220,hi=1500)*env(4.6,LEAD,0,2.4)
    cues[f'ring{k}']=end(level(verb(tone+.42*air,3.2,.45),-28.5),6.0)
for k,nn in enumerate(['F#4','A4','B4','C#5','E5']): # drops of light
    d=stretch(PAD,1.5,[(nn,1),(nn[:-1]+str(int(nn[-1])-1),.35)],width=.10,tilt=1.5,win=16384)*env(1.5,.030,.03,4.5); cues[f"drop{k}"]=end(level(verb(d,2.6,.36),-30.5),2.8)
sand=stretch(SAND,3.6,lo=350,hi=2600,win=4096)*env(3.6,.9,.5,1.5)
cues['fall']=end(level(verb(sand+.7*stretch(PAD,3.6,[('E3',.8),('A3',.7),('C#4',.3)])*env(3.6,1.2,.3),2.8,.45),-29.5),5.0)
cues['touch']=end(level(verb(stretch(PAD,5,[('A2',1),('E3',.75),('A3',.6),('C#4',.35)])*env(5,1.5,.3,1.8),3.8,.5),-31),6.5)   # only colours the music's first chord, which grows from here
def save(n,x):
    w=wave.open(n,'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x,-1,1)*32767+rng.uniform(-.5,.5,x.shape)).round().astype('<i2').tobytes()); w.close()
def bed(secs,lap=4):   # a faint breath under the whole intro, joined to its own start so it can go round
    x=stretch(WIND,secs+lap,lo=420,hi=1500)*.32+stretch(PAD,secs+lap,[('A3',1),('E4',.7),('C#5',.25)],width=.10)*.75   # A major, nothing low
    n=int(secs*SR); k=int(lap*SR); u=np.linspace(0,np.pi/2,k)[:,None]; y=x[:n].copy(); y[:k]=y[:k]*np.sin(u)+x[n:n+k]*np.cos(u); return y
cues['bed']=level(bed(16),-35.5)
# Weight: a deep, perfectly steady root under each swell, always the root of an open major chord. No beating, no
# tremble, no sudden stop. Its soft octave and fifth above let small speakers suggest it.
def deep(note,secs,up,hold,db):
    t=np.arange(int(secs*SR))/SR; f=hz(note); x=np.sin(2*np.pi*f*t)+.42*np.sin(4*np.pi*f*t)+.16*np.sin(6*np.pi*f*t)+.05*np.sin(8*np.pi*f*t)
    return level(np.repeat(x[:,None],2,1)*env(secs,up,hold,1.5),db-3.5)
def under(name,x):
    y=cues[name]; n=min(len(x),len(y)); y=y.copy(); y[:n]+=x[:n]; cues[name]=end(y,len(y)/SR)
under('open',deep('A1',6.4,1.4,.8,-27.5))
for k,root in enumerate(('D2','A1','A1','D2')): under(f'ring{k}',deep(root,5.9,2.1,.3,-27))
under('touch',deep('A1',6.4,1.8,.6,-30))
b=cues['bed']; t=np.arange(len(b))/SR; turns=lambda f:round(f*len(b)/SR)*SR/len(b)   # whole turns, so it still goes round
low=sum(a*np.sin(2*np.pi*turns(hz(n))*t) for n,a in(('A1',1),('A2',.55),('E3',.16))); cues['bed']=b+level(np.repeat(low[:,None],2,1),-39)

# Three moving pictures that had almost no sound: the net of lights, the film, and the grains gathering into the name.
def scatter(secs,notes):
    o=np.zeros((int(secs*SR),2))
    for at,n,pan,db in notes:
        x=level(verb(stretch(PAD,1.4,[(n,1)],width=.10,tilt=1.6,win=16384)*env(1.4,.05,.02,4),2.8,.55),db)*np.array([min(1,1-pan),min(1,1+pan)]); i=int(at*SR); x=x[:len(o)-i]; o[i:i+len(x)]+=x
    return end(o,secs)
cues['net']=scatter(6,((0,'C#5',-.5,-34),(.42,'E5',.45,-35),(.95,'A5',-.2,-37),(1.75,'B4',.6,-35),(2.4,'E5',-.4,-35)))
# The film climbs to the name. The user put their own moving reverb on this climb, with every sound cut dead at 8.242 s
# of the recording, so this is their recording, untouched: the synth stops the moment SEM studio stands complete, 6.02 s
# after the film begins, and their reverb rings on. It already holds the breath and the drops of the gathering grains.
CUT=6.02; film=load('film-climb-reverb',8.242-CUT,CUT+6.68); k=int(.25*SR); film[:k]*=np.linspace(0,1,k)[:,None]; k=int(.05*SR); film[-k:]*=np.linspace(1,0,k)[:,None]; cues['film']=film
# As the reverb dies away the breath of the intro carries on under it, very low and without its hum, until the sand and
# the home music are there (6.79 s after the cut). It starts .6 s after the cut, so the stop itself is heard.
b=cues['bed'][:]; F=np.fft.rfft(b,axis=0); f=np.fft.rfftfreq(len(b),1/SR)[:,None]; b=level(np.fft.irfft(F/np.sqrt(1+(120/np.maximum(f,1))**6),len(b),axis=0),-31.45); t=np.arange(int(11*SR))/SR+.6
cues['rest']=b[:len(t)]*(np.sin(np.clip((t-.6)/2.6,0,1)*np.pi/2)**2*10**(np.interp(t,[3,6.79],[-4,-1])/20)*np.cos(np.clip((t-6.79)/4.5,0,1)*np.pi/2)**2)[:,None]
if __name__=='__main__':
    parts=[np.zeros((int(.15*SR),2))]; at=.15; R={}
    for k,x in cues.items(): R[k]=[round(at,4),round(len(x)/SR,3)]; parts+=[x,np.zeros((int(.15*SR),2))]; at+=len(x)/SR+.15
    with tempfile.TemporaryDirectory() as folder:
        path=os.path.join(folder,'sprite.wav'); save(path,np.concatenate(parts))
        subprocess.run(['ffmpeg','-v','error','-y','-i',path,'-c:a','libmp3lame','-b:a','96k','assets/intro-ambient-sfx.mp3'],check=True)
    print(json.dumps(R))
