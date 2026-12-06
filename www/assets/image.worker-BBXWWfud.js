const b=new TextEncoder;function j(n,a,t){const i=Math.max(1,Math.round(a*.75)),s=Math.max(1,Math.round(t*.75)),e=[];let c=0;const o=g=>{const M=typeof g=="string"?b.encode(g):g;e.push(M),c+=M.length},h=[],r=g=>{h[g]=c,o(`${g} 0 obj
`)};o(`%PDF-1.4
%âãÏÓ
`),r(1),o(`<< /Type /Catalog /Pages 2 0 R >>
endobj
`),r(2),o(`<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
`),r(3),o(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${i} ${s}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>
endobj
`);const f=`q
${i} 0 0 ${s} 0 0 cm
/Im0 Do
Q
`;r(4),o(`<< /Length ${b.encode(f).length} >>
stream
`),o(f),o(`endstream
endobj
`),r(5),o(`<< /Type /XObject /Subtype /Image /Width ${a} /Height ${t} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${n.length} >>
stream
`),o(n),o(`
endstream
endobj
`);const w=c;let l=`xref
0 6
0000000000 65535 f 
`;for(let g=1;g<=5;g+=1)l+=`${String(h[g]).padStart(10,"0")} 00000 n 
`;o(l),o(`trailer
<< /Size 6 /Root 1 0 R >>
startxref
${w}
%%EOF
`);const p=new Uint8Array(c);let m=0;for(const g of e)p.set(g,m),m+=g.length;return p}const d=self,v=16384*16384,P=[16,24,32,48,64,128,256];function y(n){throw d.postMessage({type:"error",message:n}),new Error(n)}function u(n){d.postMessage({type:"progress",value:n})}function x(n,a){return(n[a]|n[a+1]<<8|n[a+2]<<16|n[a+3]<<24)>>>0}function $(n){if(n.length<6)return null;const a=n[2]|n[3]<<8;let t=null;for(let i=0;i<a;i+=1){const s=6+i*16;if(s+16>n.length)break;const e=x(n,s+8),c=x(n,s+12);c+8<=n.length&&e>0&&n[c]===137&&n[c+1]===80&&n[c+2]===78&&n[c+3]===71&&(!t||e>t.size)&&(t={size:e,offset:c})}return t?n.slice(t.offset,Math.min(n.length,t.offset+t.size)):null}async function T(n,a){const t=new Uint8Array(n);let i=t,s="application/octet-stream";if(a==="ico"){const e=$(t);e||y("This ICO stores legacy bitmap layers that browsers cannot decode."),i=e,s="image/png"}else a==="jpg"?s="image/jpeg":a==="svg"?y("SVG is rasterised before reaching the worker."):s=`image/${a}`;try{const e=new Blob([i],{type:s});return await createImageBitmap(e)}catch{y(`This ${a.toUpperCase()} file could not be decoded by your browser. Try another copy of the file.`)}}function B(n,a,t){let i=t.width&&t.width>0?t.width:n,s=t.height&&t.height>0?t.height:a;return t.lockAspect&&(t.width&&t.width>0?s=Math.round(a/n*t.width):t.height&&t.height>0?i=Math.round(n/a*t.height):(i=n,s=a)),i*s>v&&y("The requested dimensions exceed the 16,384 × 16,384 pixel safety limit."),{width:Math.max(1,i),height:Math.max(1,s)}}function S(n,a){const t=new OffscreenCanvas(n,a),i=t.getContext("2d");return i||y("Your browser could not create a 2D canvas for this conversion."),{canvas:t,context:i}}function C(n,a,t,i){const{canvas:s,context:e}=S(a,t);return e.imageSmoothingEnabled=!0,e.imageSmoothingQuality="high",i&&(e.fillStyle=i,e.fillRect(0,0,a,t)),e.drawImage(n,0,0,a,t),s}function I(n){return new Uint8Array(n)}async function z(n,a){const t=[];for(const o of P){const{canvas:h,context:r}=S(o,o);r.imageSmoothingEnabled=!0,r.imageSmoothingQuality="high";const f=Math.min(o/n.width,o/n.height),w=Math.max(1,Math.round(n.width*f)),l=Math.max(1,Math.round(n.height*f));r.drawImage(n,Math.round((o-w)/2),Math.round((o-l)/2),w,l);const p=await h.convertToBlob({type:"image/png"});t.push({size:o,png:new Uint8Array(await p.arrayBuffer())})}const i=6+t.length*16,s=t.reduce((o,h)=>o+h.png.length,i),e=new Uint8Array(s);e[0]=0,e[1]=0,e[2]=1,e[3]=0,e[4]=t.length&255,e[5]=t.length>>8&255;let c=i;return t.forEach((o,h)=>{const r=6+h*16;e[r]=o.size===256?0:o.size,e[r+1]=o.size===256?0:o.size,e[r+2]=0,e[r+3]=0,e[r+4]=1,e[r+5]=0,e[r+6]=32,e[r+7]=0;const f=o.png.length;e[r+8]=f&255,e[r+9]=f>>8&255,e[r+10]=f>>16&255,e[r+11]=f>>24&255,e[r+12]=c&255,e[r+13]=c>>8&255,e[r+14]=c>>16&255,e[r+15]=c>>24&255,e.set(o.png,c),c+=f}),e}d.onmessage=async n=>{const{from:a,to:t,bytes:i,options:s}=n.data;try{u(4);const e=await T(i,a);if(u(28),t==="ico"){const m=await z(e,s);u(100),d.postMessage({type:"done",buffer:m.buffer,mime:"image/x-icon"},[m.buffer]),e.close();return}const{width:c,height:o}=B(e.width,e.height,s),r=C(e,c,o,t==="jpg"||t==="pdf"?s.background||"#ffffff":null);if(e.close(),u(56),t==="pdf"){const m=await r.convertToBlob({type:"image/jpeg",quality:Math.min(1,Math.max(.2,s.quality/100))});u(82);const g=j(I(await m.arrayBuffer()),c,o);u(100),d.postMessage({type:"done",buffer:g.buffer,mime:"application/pdf"},[g.buffer]);return}const f=t==="jpg"?"image/jpeg":`image/${t}`,w=t==="png"?void 0:Math.min(1,Math.max(.1,s.quality/100)),l=await r.convertToBlob({type:f,quality:w});u(92),l.type!==f&&y(`Your browser cannot encode ${t.toUpperCase()} from canvas. Pick PNG, JPG, WEBP or PDF instead.`);const p=await l.arrayBuffer();u(100),d.postMessage({type:"done",buffer:p,mime:f},[p])}catch(e){e instanceof Error?d.postMessage({type:"error",message:e.message}):d.postMessage({type:"error",message:"Image conversion failed."})}};
