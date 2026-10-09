import json,re,shutil,subprocess
from pathlib import Path
root=Path(__file__).resolve().parent.parent
short=root/'videos/2026-10-01-bresenham-short'; main=root/'videos/2026-10-01-bresenham-explained'
t=json.loads((root/'public/2026-10-01-bresenham-short/timeline.json').read_text())
script=json.loads((short/'script.json').read_text())['script']
# Correct the ASR's technical vocabulary using the approved spoken script.
segments=[
'Bresenham biến việc chọn pixel thành phép cộng số nguyên như thế nào?',
'Với đoạn từ A bằng một, một đến B bằng tám, năm, khi sang cột kế tiếp chỉ có hai ứng viên: E, đi ngang, và NE, đi chéo lên.',
'Ta đặt trung điểm M ở giữa chúng. Đường nằm dưới M thì chọn E; nằm trên hoặc đi qua M thì chọn NE.',
'Từ hàm F của đường thẳng, ta kiểm tra D bằng hai F tại M.',
'Quy tắc là D âm chọn E, D không âm chọn NE.',
'Với đen-ta ích bằng bảy và đen-ta y bằng bốn, D ban đầu bằng hai nhân bốn trừ bảy, tức một.',
'Vì D không âm, bước đầu chọn NE đến hai, hai. D mới bằng một trừ sáu, tức âm năm.',
'Bước thứ hai D âm, chọn E đến ba, hai; cộng tám để được D bằng ba.',
'Bước thứ ba D dương, lại chọn NE đến bốn, ba; trừ sáu còn âm ba.',
'Không cần phép chia trong vòng lặp: E cộng hai đen-ta y,',
'còn NE cộng hai đen-ta y trừ hai đen-ta ích.',
'Đó là ý tưởng cốt lõi của Bresenham.',
'Xem bài chính để thấy đủ bảng bảy quyết định và cách mở rộng các hướng khác.'
]
assert len(segments)==len(t['segments'])
cs=[]
for text,s in zip(segments,t['segments']):
 words=text.split();chunks=[];g=[]
 for w in words:
  if len(' '.join(g+[w]))>60:chunks.append(g);g=[]
  g.append(w)
 if g:chunks.append(g)
 off=0
 for chunk in chunks:
  start=s['start']+(s['end']-s['start'])*off/len(words);off+=len(chunk);end=s['start']+(s['end']-s['start'])*off/len(words)
  lines=['']
  for w in chunk:
   if len(lines[-1])+len(w)>33 and len(lines)==1:lines.append('')
   lines[-1]+=(' ' if lines[-1] else '')+w
  cs.append({'start':start,'end':end,'text':'\n'.join(lines)})
def stamp(v):
 n=round(v*1000);return f'{n//3600000:02}:{n//60000%60:02}:{n//1000%60:02},{n%1000:03}'
(short/'output/bresenham-short.srt').write_text('\n\n'.join(f"{i+1}\n{stamp(c['start'])} --> {stamp(c['end'])}\n{c['text']}" for i,c in enumerate(cs))+'\n')
(short/'output/bresenham-short-transcript.md').write_text('# Bresenham: chọn pixel bằng phép cộng số nguyên\n\n'+'\n\n'.join(s['text'] for s in script))
# Provide runnable reference code beside the delivery files.
shutil.copy(main/'bresenham.py',main/'output/bresenham.py')
for s in ['src/Root.tsx','src/VideoContent.tsx','src/ShortVideo.tsx']:
 dest=main/'source-snapshot'/s;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy(root/s,dest)
for folder in ['src/scenes','src/bresenham']:
 shutil.copytree(root/folder,main/'source-snapshot'/folder,dirs_exist_ok=True)
(main/'output/README.md').write_text('''# Bresenham — bản giao\n\n- bresenham-explained.mp4: 1920×1080, 30 fps, H.264 + AAC, khoảng 9 phút 03 giây.\n- bresenham-explained.srt: phụ đề tiếng Việt tối đa hai dòng.\n- bresenham-explained-transcript.md: lời thoại đầy đủ.\n- bresenham-explained-thumbnail.png: thumbnail ngang 1920×1080.\n- bresenham.py: code Python trong phạm vi dx>0 và 0<=dy<=dx.\n\nBản dọc riêng trong videos/2026-10-01-bresenham-short/output, dài 65 giây.\n\nGiọng đọc tổng hợp Gemini Achird. Công thức, lưới, code và pixel được dựng bằng SVG/React. Nhạc nền mặc định của template creative/free-style-sfx; âm chuyển cảnh whoosh/page-turn của Remotion.\n\nPhụ đề dùng mốc ASR và được sửa theo lời thoại; các vùng ASR không nhận rõ được nội suy theo cụm, không phải căn chỉnh âm vị thủ công.\n''')
print('Delivery documentation and short subtitles written.')
