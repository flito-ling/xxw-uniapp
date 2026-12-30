// Coordinates are normalized to the image. Line widths and font sizes use its width.
export function inkSvg(strokes,ratio){
  if(!Number.isFinite(ratio)||ratio<=0)throw new Error('图片尺寸无效')
  const height=1000*ratio
  const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const unit=n=>Number.isFinite(n)&&n>=0&&n<=1
  const body=strokes.map(s=>{
    if(!/^#[a-f0-9]{6}$/i.test(s.color)||!unit(s.width)||!s.points?.length ||
        !s.points.every(([x,y])=>unit(x)&&unit(y)))throw new Error('批注数据异常')
    const points=s.points.map(([x,y])=>[1000*x,height*y])
    const [x,y]=points[0]
    if(s.tool==='text'){
      if(!Number.isFinite(s.font_size))throw new Error('批注字号异常')
      return s.text.split('\n').map((line,i)=>'<text fill="'+s.color+'" font-size="'+s.font_size+
        '" x="'+x+'" y="'+(y+s.font_size*(.9+i*1.25))+'">'+escape(line)+'</text>').join('')
    }
    if(points.length===1)return '<circle fill="'+s.color+'" cx="'+x+'" cy="'+y+'" r="'+s.width*500+'"/>'
    return '<polyline fill="none" stroke="'+s.color+'" stroke-width="'+s.width*1000+
      '" stroke-linecap="round" stroke-linejoin="round" points="'+points.join(' ')+'"/>'
  }).join('')
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 '+height+'" preserveAspectRatio="none">'+body+'</svg>'
}
export function inkUrl(strokes,ratio){
  const bytes=encodeURIComponent(inkSvg(strokes,ratio)).replace(/%([0-9A-F]{2})/g,(_,hex)=>String.fromCharCode(parseInt(hex,16)))
  return 'data:image/svg+xml;base64,'+uni.arrayBufferToBase64(Uint8Array.from(bytes,c=>c.charCodeAt(0)).buffer)
}
