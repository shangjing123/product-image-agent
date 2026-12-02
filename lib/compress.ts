const MAX=3_000_000;
export async function compressPhoto(file:File):Promise<{file:File;original:number;width:number;height:number}>{
 if(file.size>60_000_000)throw new Error('照片超过 60 MB，请选择一张较小的照片。');
 if(!/image\//.test(file.type)&&!(/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name)))throw new Error('请选择 JPG、PNG、WebP 或 HEIC 商品照片。');
 let blob:Blob=file;
 if(/heic|heif/i.test(file.type+' '+file.name)){
  try{const {default:heic2any}=await import('heic2any');const converted=await heic2any({blob:file,toType:'image/jpeg',quality:0.9});blob=Array.isArray(converted)?converted[0]:converted;}
  catch{throw new Error('这张 HEIC 照片无法读取，请使用相册导出的 JPG 照片。');}
 }
 let bitmap:ImageBitmap;try{bitmap=await createImageBitmap(blob,{imageOrientation:'from-image'});}catch{throw new Error('无法读取这张图片，请换一张完整的 JPG、PNG 或 WebP 照片。');}
 try{
  const canvas=document.createElement('canvas');const context=canvas.getContext('2d');if(!context)throw new Error('浏览器无法处理图片，请更新浏览器后重试。');
  let scale=Math.min(1,3072/Math.max(bitmap.width,bitmap.height));
  for(let round=0;round<8;round++){
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const quality of [0.92,0.82,0.70,0.55]){
    const output=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('图片压缩失败，请重试。')),'image/jpeg',quality));
    if(output.size<=MAX)return {file:new File([output],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'}),original:file.size,width:canvas.width,height:canvas.height};
   }scale*=0.75;
  }throw new Error('压缩后仍超过 3 MB，请换一张照片。');
 }finally{bitmap.close();}
}
