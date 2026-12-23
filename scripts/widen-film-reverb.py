"""Draws out the tail of assets/film-climb-reverb.mp3 to twice its length at the same pitch, so its echoes come every
0.5 s instead of 0.25 s, and writes assets/film-climb-reverb-wide.mp3. Needs numpy and ffmpeg. Run from the project folder."""
import subprocess
import numpy as np
SR=44100; raw=subprocess.run(['ffmpeg','-v','error','-i','assets/film-climb-reverb.mp3','-ar',str(SR),'-ac','2','-f','s16le','-'],capture_output=True,check=True).stdout; r=np.frombuffer(raw,'<i2').reshape(-1,2)[:12*SR]/32768.
cut=int(5.44*SR); pad=int(.5*SR)
def pv(x,win,rate=2.0):   # phase vocoder with the phases locked round each peak, both channels together
    hs=win//8; ha=hs/rate; w=np.hanning(win); n=int((len(x)-win)/ha); out=np.zeros((int(n*hs)+win,2)); norm=np.zeros(len(out)); k=np.arange(win//2+1); om=2*np.pi*k/win; ph=None
    for i in range(n):
        a=int(round(i*ha)); X=np.fft.rfft(x[a:a+win]*w[:,None],axis=0)
        if ph is None: ph=np.angle(X); base=ph.copy()
        else:
            P=np.fft.rfft(x[max(0,a-hs):max(0,a-hs)+win]*w[:,None],axis=0) if a>=hs else X
            d=np.angle(X)-np.angle(P)-om[:,None]*hs; d-=2*np.pi*np.round(d/2/np.pi); adv=(om[:,None]*hs+d) if a>=hs else om[:,None]*hs
            m=abs(X).sum(1); pk=np.where((m[2:-2]>m[1:-3])&(m[2:-2]>=m[3:-1])&(m[2:-2]>m[:-4])&(m[2:-2]>=m[4:]))[0]+2
            if len(pk):
                own=pk[np.searchsorted((pk[1:]+pk[:-1])/2,k)]; new=ph+adv; mid=np.angle(X); lead=np.argmax(abs(X[own]),axis=1); rot=(new[own,lead]-mid[own,lead])[:,None]; base=mid+rot   # one turn for both sides keeps the width
            else: base=ph+adv
            ph=base
        out[i*hs:i*hs+win]+=np.fft.irfft(abs(X)*np.exp(1j*ph),win,axis=0)*w[:,None]; norm[i*hs:i*hs+win]+=w*w
    return out/np.maximum(norm,.05)[:,None]
def split(x,fc=180):
    F=np.fft.rfft(x,axis=0); f=np.fft.rfftfreq(len(x),1/SR)[:,None]; g=1/(1+(f/fc)**8); return np.fft.irfft(F*g,len(x),axis=0),np.fft.irfft(F*(1-g),len(x),axis=0)
src=r[cut-pad:]; src=np.pad(src,((0,16384),(0,0))); lo,hi=split(src); L=pv(lo,8192); H=pv(hi,4096); n=min(len(L),len(H)); t=(L[:n]+H[:n])[2*pad:]
t=t[:int(13.1*SR)]; f=int(.08*SR); head=r[:cut+f].copy(); a=np.sin(np.linspace(0,np.pi/2,f))[:,None]; head[-f:]*=np.sqrt(1-a*a); t=t.copy(); t[:f]*=a
y=np.zeros((cut+len(t),2)); y[:len(head)]+=head; y[cut:]+=t; k=int(2.5*SR); y[-k:]*=np.cos(np.linspace(0,np.pi/2,k))[:,None]
pcm=(np.clip(y,-1,1)*32767).round().astype('<i2').tobytes()
subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(SR),'-ac','2','-i','-','-c:a','libmp3lame','-b:a','320k','assets/film-climb-reverb-wide.mp3'],input=pcm,check=True)
