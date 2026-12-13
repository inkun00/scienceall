// Keep the decoded originals available while the user pans the loupe.
// A missing photograph must never earn an observation.
export function preloadSpecimens(specimens, onHint) {
  const photos=new Map();
  function loadPhoto(id) {
    const img=new Image();
    const photo={img,state:'loading'};
    photos.set(id,photo);
    img.onload=async()=>{
      try { await img.decode(); } catch { /* Some browsers only decode on paint. */ }
      photo.state=img.naturalWidth>0?'ready':'error';
    };
    img.onerror=()=>{photo.state='error';};
    img.src=specimens[id].photoUrl;
  }
  Object.keys(specimens).forEach(loadPhoto);
  let current=null;
  let notified=null;
  return (id,quiet=false)=>{
    if(current!==id) {
      if (!id && notified==='loading' && !quiet) {
        onHint?.('사진을 보려면 돋보기를 다시 '+specimens[current].label+' 위에 대세요.');
      }
      current=id;
      notified=null;
      if(id && photos.get(id).state==='error') loadPhoto(id);
    }
    if (!id) return false;
    const state=photos.get(id).state;
    if(state==='ready') {
      notified=null;
      return true;
    }
    if(notified!==state) {
      notified=state;
      onHint?.(state==='error'?'사진을 불러오지 못했어요. 돋보기를 뗐다가 다시 대 보세요.'
        : specimens[id].label+' 사진을 준비하고 있어요. 잠시 그대로 두세요.');
    }
    return false;
  };
}
