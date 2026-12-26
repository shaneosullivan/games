"""How src/assets/calm.mp3 was made: a tune of our own, so nobody else has a say in it.

Soft electric piano, a thumb piano for the tune, and a warm pad, 97 seconds.

  python3 calm.py && ffmpeg -i calm.wav -af volume=-15dB -b:a 80k ../src/assets/calm.mp3

It is made quiet, because an iPad will not turn one sound down for a page."""
import numpy as np, wave
R=44100; BPM=70; B=60/BPM; rng=np.random.default_rng(7)
N={n:i for i,n in enumerate("C C# D D# E F F# G G# A A# B".split())}; N['Bb']=10; N['Eb']=3
def hz(s): return 440*2**((N[s[:-1]]+12*(int(s[-1])+1)-69)/12)
BARS=28; L=int((BARS*4*B)*R); out=np.zeros((2,L+R*8))
def put(t,x,pan=0,g=1):
    i=int(t*R); l,r=np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)
    out[0,i:i+len(x)]+=x*g*l; out[1,i:i+len(x)]+=x*g*r
def keys(f,long,vel=1):              # felt-soft electric piano
    n=int((long+1.6)*R); t=np.arange(n)/R; d=np.exp(-t*(1.1+f/900))
    x=np.sin(2*np.pi*f*t+ .75*vel*np.exp(-t*3.2)*np.sin(2*np.pi*f*t))+.10*np.sin(2*np.pi*f*4*t)*np.exp(-t*9)
    e=np.minimum(1,t/.012)*d*np.where(t>long,np.exp(-(t-long)*4),1); return x*e*vel
def pluck(f,vel=1):                  # the tune: like a thumb piano
    n=int(2.6*R); t=np.arange(n)/R
    x=np.sin(2*np.pi*f*t)*np.exp(-t*2.3)+.22*np.sin(2*np.pi*f*3*t)*np.exp(-t*8)+.05*np.sin(2*np.pi*f*5.4*t)*np.exp(-t*22)
    return x*np.minimum(1,t/.005)*np.minimum(1,(2.6-t)/.2)*vel
def pad(f,long):
    n=int((long+1.8)*R); t=np.arange(n)/R; x=0
    for c in (-.0022,0,.0021):
        for h,a in ((1,1),(2,.28),(3,.09)): x=x+a*np.sin(2*np.pi*f*(1+c)*h*t+rng.random()*6.28)
    return x*np.minimum(1,t/1.3)*np.minimum(1,np.maximum(0,(long+1.8-t))/1.8)/3
def bass(f,long):
    n=int(long*R); t=np.arange(n)/R; return (np.sin(2*np.pi*f*t)+.25*np.sin(4*np.pi*f*t)*np.exp(-t*4))*np.minimum(1,t/.02)*np.exp(-t*.9)*np.minimum(1,(long-t)/.08)
C={'F':('F2',"A3 C4 E4 G4"),'Am':('A2',"G3 C4 E4 G4"),'Bb':('Bb2',"A3 D4 F4 A4"),'C':('C3',"G3 C4 D4 G4"),'Dm':('D3',"A3 C4 F4 A4"),'Gm':('G2',"Bb3 D4 F4 A4"),'E':('F2',"A3 C4 F4 A4")}
A="F Am Bb C F Am Bb C".split(); Bs="Dm Am Bb F Gm Dm Bb C".split()
prog=["F","Bb"]+A+Bs+A+["Bb","E"]                       # way in, tune, middle, tune, way out
tuneA="A4:1.5 C5:.5 E5:2|D5:1 C5:1 G4:2|F4:.5 A4:.5 D5:1 C5:2|G4:1 D5:1 C5:2|A4:1.5 C5:.5 F5:2|E5:1 D5:.5 C5:.5 G4:2|D5:.5 C5:.5 A4:1 F4:2|G4:1 A4:1 C5:2".split("|")
tuneB="F5:2 E5:1 D5:1|C5:3 -:1|D5:1 F5:1 A5:2|G5:1.5 F5:.5 C5:2|D5:2 Bb4:1 D5:1|A4:3 -:1|Bb4:1 D5:1 F5:1 D5:1|E5:1 D5:1 G4:2".split("|")
tune=[None]*2+tuneA+tuneB+tuneA+["A4:1 F4:1 D5:2","C5:1 A4:1 F4:2"]
for b,c in enumerate(prog):
    t0=b*4*B; root,ch=C[c]; ch=ch.split()
    for n in ch[:3]: put(t0,pad(hz(n),4*B),rng.uniform(-.5,.5),.05)
    put(t0,bass(hz(root),2.4*B),0,.2)
    if b<BARS-1: put(t0+2.5*B,bass(hz(root),1.4*B),0,.13)
    for beat,ix in ((0,0),(.5,1),(1,2),(1.5,3),(2,2),(2.5,1),(3,2),(3.5,1)):   # rocking, a touch late off the beat
        if b==BARS-1 and beat>1.5: break
        put(t0+(beat+(.06 if beat%1 else 0))*B+rng.uniform(0,.012),keys(hz(ch[ix]),.9*B,.75+.2*(beat==0)),-.25+.12*ix,.085)
    if tune[b]:
        at=0
        for w in tune[b].split():
            n,d=w.split(":"); d=float(d)
            if n!='-': put(t0+at*B+rng.uniform(0,.015),pluck(hz(n),.8+.2*(at==0)),.22,.17)
            at+=d
    if 2<=b<BARS-2:                                        # a brush, hardly there
        for beat in range(4):
            n=int(.16*R); x=rng.normal(size=n); x=np.diff(x,prepend=0)*np.exp(-np.arange(n)/R*26)
            put(t0+(beat+.5)*B,x,.35,.010 if beat%2 else .006)
# a small warm room
n=int(2.2*R); tail=rng.normal(size=(2,n))*np.exp(-np.arange(n)/R*3.1); k=np.exp(-np.arange(400)/60); k/=k.sum()
tail=np.array([np.convolve(x,k)[:n] for x in tail]); tail/=np.sqrt((tail**2).sum(1,keepdims=True))
S=2**int(np.ceil(np.log2(out.shape[1]+n))); wet=np.fft.irfft(np.fft.rfft(out,S)*np.fft.rfft(tail,S),S)[:,:out.shape[1]]
mix=out+wet*.34
end=L+int(1.0*R); mix=mix[:,:end]; f=int(1.6*R); mix[:,-f:]*=np.linspace(1,0,f)**1.5
mix/=np.abs(mix).max()/.9
print('seconds',mix.shape[1]/R,'rms',np.sqrt((mix**2).mean()),'peak at',np.abs(mix).max(0).argmax()/R)
w=wave.open('calm.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(R); w.writeframes((mix.T*32767).astype('<i2').tobytes()); w.close()
