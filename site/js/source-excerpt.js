function mark(box, frame) {
  const node = element('span','mark');
  const [x,y,w,h] = frame;
  Object.assign(node.style,{
    left:100*(box[0]-x)/w+'%', top:100*(box[1]-y)/h+'%',
    width:100*(box[2]-box[0])/w+'%', height:100*(box[3]-box[1])/h+'%'
  });
  return node;
}

function sourceCrop(proof, bounds, highlight) {
  const [x,y,w,h] = bounds;
  const frame = element('div','crop');
  frame.style.aspectRatio = w+' / '+h;
  const img = element('img');
  img.src = 'assets/'+(proof.image || proof.doc+'-'+proof.page+'.webp');
  img.alt = '';
  Object.assign(img.style,{width:(proof.size?.[0] || 612)/w*100+'%',left:-x/w*100+'%',top:-y/h*100+'%'});
  frame.append(img);
  if(highlight) frame.append(...proof.boxes.map(box=>mark(box,bounds)));
  return frame;
}

function croppedEvidence(proof, showContext) {
  const left = Math.min(...proof.boxes.map(b=>b[0]));
  const right = Math.max(...proof.boxes.map(b=>b[2]));
  const top = Math.min(...proof.boxes.map(b=>b[1]));
  const bottom = Math.max(...proof.boxes.map(b=>b[3]));
  const [width,height]=proof.size || [612,792];
  const w = Math.min(width,Math.max(230,right-left+32)), h = Math.min(height,Math.max(showContext ? w*.43 : 0,bottom-top+34));
  const x = Math.max(0,Math.min(width-w,(left+right-w)/2)), y = Math.max(0,Math.min(height-h,(top+bottom-h)/2));
  return sourceCrop(proof,[x,y,w,h],true);
}
