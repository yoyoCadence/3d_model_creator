// The lab page: a gallery (no hash) and one asset (#id). Everything shown comes from the asset folders; the model is built live from its code.
import { gallery } from './gallery.js';
import { openAsset, closeAsset } from './asset.js';

const $ = (id) => document.getElementById(id);
const list = await fetch('catalog.json').then((r) => r.json()).catch(() => null);
if (!list) $('wait').textContent = '讀不到清單。重新整理一次；如果是在本機看，要用網頁伺服器開（例：在 lab 資料夾跑 npx http-server）。';
else {
  gallery(list); let scroll = 0;
  const route = () => {
    const id = decodeURIComponent(location.hash.slice(1)), item = list.find((x) => x.id === id), was = $('asset').hidden;
    if (item) { if (was) scroll = scrollY; $('gallery').hidden = true; $('asset').hidden = false; scrollTo(0, 0); openAsset(item, list); document.title = `${item.name}｜資產實驗室`; } else {
      $('asset').hidden = true; $('gallery').hidden = false; closeAsset(); document.title = '資產實驗室';
      if (id) document.getElementById(id)?.scrollIntoView(); else if (!was) scrollTo(0, scroll);
    }
  };
  addEventListener('hashchange', route); route();
}
