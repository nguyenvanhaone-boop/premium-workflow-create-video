import json,re,difflib,unicodedata,subprocess,shutil
from pathlib import Path
root=Path(__file__).resolve().parent.parent
slug='2026-10-01-bresenham-explained'
pub=root/'public'/slug; vid=root/'videos'/slug
src=json.loads((vid/'script/script.json').read_text())['script']
raw=pub/'timeline.raw.json'
if not raw.exists(): shutil.copy(pub/'timeline.json',raw)
t=json.loads(raw.read_text()); words=t['words']
# Insert deliberate thinking time without changing speech speed.
pauses=[(309.43,1),(314.03,1),(318.33,1),(484.06,5)]
def shift(v): return v+sum(d for at,d in pauses if v>=at)
original=pub/'voice.original.mp3'
if not original.exists(): shutil.copy(pub/'voice.mp3',original)
if not (pub/'voice.timed.mp3').exists():
 filters=[]; names=[]; last=0
 for i,(at,d) in enumerate(pauses+[(t['duration'],0)]):
  filters.append(f'[0:a]atrim=start={last}:end={at},asetpts=PTS-STARTPTS[a{i}]');names.append(f'[a{i}]')
  if d: filters.append(f'anullsrc=r=24000:cl=mono,atrim=duration={d}[s{i}]');names.append(f'[s{i}]')
  last=at
 filters.append(''.join(names)+f'concat=n={len(names)}:v=0:a=1[out]')
 subprocess.run(['ffmpeg','-v','error','-y','-i',str(original),'-filter_complex',';'.join(filters),'-map','[out]','-c:a','libmp3lame','-q:a','2',str(pub/'voice.timed.mp3')],check=True)
shutil.copy(pub/'voice.timed.mp3',pub/'voice.mp3')
# Source-word alignment uses ASR anchors, interpolating only unmatched spans.
def norm(s):
 s=unicodedata.normalize('NFD',s.lower());s=''.join(c for c in s if unicodedata.category(c)!='Mn').replace('đ','d')
 return re.sub(r'[^a-z0-9]','',s)
source=' '.join(s['text'] for s in src).split(); a=[norm(s) for s in source];b=[norm(w['word']) for w in words]
anchors={}
for block in difflib.SequenceMatcher(None,a,b,autojunk=False).get_matching_blocks():
 for k in range(block.size): anchors[block.a+k]=(words[block.b+k]['start'],words[block.b+k]['end'])
keys=sorted(anchors)
aligned=[]
for i,word in enumerate(source):
 if i in anchors: start,end=anchors[i]
 else:
  left=max((k for k in keys if k<i),default=-1);right=min((k for k in keys if k>i),default=len(source))
  lo=anchors[left][1] if left>=0 else 0;hi=anchors[right][0] if right<len(source) else t['duration']
  start=lo+(hi-lo)*(i-left-1)/(right-left-1);end=lo+(hi-lo)*(i-left)/(right-left-1)
 aligned.append({'word':word,'start':shift(start),'end':shift(end)})
# Stable short subtitle phrases; maximum two lines and 76 characters.
captions=[];group=[]
for w in aligned:
 if group and (len(' '.join(x['word'] for x in group+[w]))>76 or w['start']-group[-1]['end']>.8 or w['end']-group[0]['start']>5):
  captions.append({'start':group[0]['start'],'end':group[-1]['end'],'text':' '.join(x['word'] for x in group)});group=[]
 group.append(w)
 if w['word'].endswith(('.', '?', '!')) and len(group)>=4:
  captions.append({'start':group[0]['start'],'end':group[-1]['end'],'text':' '.join(x['word'] for x in group)});group=[]
if group: captions.append({'start':group[0]['start'],'end':group[-1]['end'],'text':' '.join(x['word'] for x in group)})
for c in captions:
 text=c['text']; ws=text.split(); lines=[''];
 for w in ws:
  if len(lines[-1])+len(w)>40 and len(lines)==1:lines.append('')
  lines[-1]+=(' ' if lines[-1] else '')+w
 c['text']='\n'.join(lines)
 # Never carry text into the quiz silence.
 if c['start']<shift(484.06)-5<c['end']:c['end']=shift(484.06)-5
segments=[{**s,'start':shift(s['start']),'end':shift(s['end'])} for s in t['segments']]
timed={'duration':t['duration']+8,'segments':segments,'words':aligned,'captions':captions,'alignment':'Source transcript corrected against ASR anchors; unmatched spans interpolated.'}
(pub/'timeline.json').write_text(json.dumps(timed,ensure_ascii=False,indent=2))
def stamp(v):
 ms=round(v*1000);return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}'
(vid/'output/bresenham-explained.srt').write_text('\n\n'.join(f"{i+1}\n{stamp(c['start'])} --> {stamp(c['end'])}\n{c['text']}" for i,c in enumerate(captions))+'\n')
(vid/'output/bresenham-explained-transcript.md').write_text('# Bresenham: từ đường thẳng đến phép cộng số nguyên\n\n'+'\n\n'.join(f"## Cảnh {i+1}\n\n{s['text']}" for i,s in enumerate(src)))
starts=list(map(shift,[0,35.58,96.5,158.21,224.21,276.91,347.67,413.98,474.58]));total=int(__import__('math').ceil(timed['duration']*30))+60
names=['Màn hình chọn pixel nào?','Có cần số thực ở mỗi bước?','Vì sao chỉ E hoặc NE?','D xuất hiện từ đâu?','Vì sao chỉ cần cộng?','Bảy quyết định cụ thể','Hình học trở thành code','Vì sao đúng, mở rộng ra sao?','Bạn chọn pixel nào?']
concepts=['Zoom từ nét liên tục vào lưới pixel','Con trỏ x chạy qua các giá trị y thực và làm tròn','Phóng lớn hai ứng viên và trung điểm, thay vị trí đường','Công thức được suy ra từng dòng bên cạnh hình trung điểm','Hai trung điểm dịch ngang và chéo với các phần cộng trừ','Lưới tích lũy đủ tám pixel cùng bảng D trước và sau','Hai khối Python cố định, tô dòng theo câu đọc','Bất biến và bốn lưới minh họa các hướng','Câu hỏi, 5 giây im lặng, đáp án và đoạn hoàn chỉnh']
scenes=[]
for i,start in enumerate(starts):
 fr=round(start*30);end=round(starts[i+1]*30) if i<8 else total
 scenes.append({'id':i+1,'title':names[i],'startFrame':fr,'durationFrames':end-fr,'audioSegment':{'start':start,'end':starts[i+1] if i<8 else timed['duration'],'text':src[i]['text']},'coreIdea':names[i],'visualConcept':concepts[i],'dominantElement':'Lưới và hình học' if i!=6 else 'Code Python','informationOrder':['Câu hỏi','Mô phỏng','Kết luận'],'motionIntent':concepts[i],'safeAreaNotes':'Landscape header 80–180, content 210–900, subtitle 950–1050. Grid occupies 60–70% where applicable.','entrySfx':{'name':'pageTurn' if i in [3,6] else 'whoosh','volume':.15,'reason':'Chuyển chương nhẹ'},'transitionToNext':{'preset':'softFade' if i%2==0 else 'directionalWipe','durationFrames':18,'reason':'Chuyển sang câu hỏi tiếp theo'}})
spec={'slug':slug,'templateId':'creative/free-style-sfx','totalFrames':total,'fps':30,'width':1920,'height':1080,'video':{'title':'Hiểu và tự xây dựng Bresenham','date':'2026-10-01','bgMusic':'assets/news/music/sonican-tech-news-information.mp3'},'creativeDirection':{'concept':'Sổ tay hình học với lưới chính xác','palette':{'background':'#f6f2e9','text':'#172d3e','accent':'#dd732e'},'font':'BeVietnamPro','motionLanguage':['Zoom vào lưới','Di chuyển trung điểm','Tô pixel và code theo audio']},'audioDesign':{'mode':'sfx'},'scenes':scenes,'quizPause':{'start':487.06,'end':492.06},'decisionStarts':list(map(shift,[287.73,294.17,300.07,305.11,309.43,314.03,318.33]))}
(vid/'spec.json').write_text(json.dumps(spec,ensure_ascii=False,indent=2))
print('Frames',total,'Duration',total/30,'Scene starts',starts,'Captions',len(captions))
