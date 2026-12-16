# Hunyuan3D-2mv turbo on CPU in two phases to fit 15 GB RAM.
#   phase 1: python hy_mv_local.py HY3D_DIR diffuse  img_dir latents.pt views [seed 1234] [steps 5]
#   phase 2: python hy_mv_local.py HY3D_DIR decode   latents.pt out.glb octree
import sys, time, json, gc
import torch
sys.path.insert(0, sys.argv[1])
torch.set_grad_enabled(False)
torch.set_num_threads(4)
mode = sys.argv[2]
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline, FloaterRemover, DegenerateFaceRemover
t0 = time.time()
if mode == 'diffuse':
    from PIL import Image
    d, out, views = sys.argv[3], sys.argv[4], sys.argv[5].split(',')
    seed = int(sys.argv[6]) if len(sys.argv) > 6 else 1234
    steps = int(sys.argv[7]) if len(sys.argv) > 7 else 5
    pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained('tencent/Hunyuan3D-2mv', subfolder='hunyuan3d-dit-v2-mv-turbo',
                                                            use_safetensors=True, variant='fp16', device='cpu', dtype=torch.float32)
    pipe.to(device='cpu', dtype=torch.float32)
    print('load', round(time.time() - t0, 1), flush=True)
    imgs = {k: Image.open(f'{d}/{k}_rgba.png') for k in views}
    t1 = time.time()
    lat = pipe(image=imgs, num_inference_steps=steps, generator=torch.manual_seed(seed), output_type='latent')
    torch.save(lat, out)
    print('diffuse', round(time.time() - t1, 1), flush=True)
else:
    from hy3dgen.shapegen.models import ShapeVAE
    from hy3dgen.shapegen.pipelines import export_to_trimesh
    lat_path, out, octree = sys.argv[3], sys.argv[4], int(sys.argv[5])
    vae = ShapeVAE.from_pretrained('tencent/Hunyuan3D-2', subfolder='hunyuan3d-vae-v2-0-turbo', use_safetensors=True,
                                   variant='fp16', device='cpu', dtype=torch.float32)
    vae.enable_flashvdm_decoder(enabled=True, mc_algo='mc')
    lat = torch.load(lat_path)
    t1 = time.time()
    lat = 1. / vae.scale_factor * lat
    lat = vae(lat)
    outputs = vae.latents2mesh(lat, bounds=1.01, mc_level=0.0, num_chunks=8000, octree_resolution=octree, mc_algo='mc')
    mesh = export_to_trimesh(outputs)[0]
    print('decode', round(time.time() - t1, 1), 'faces', len(mesh.faces), flush=True)
    mesh.export(out.replace('.glb', '_raw.glb'))
    # floater removal with trimesh (pymeshlab's ply loader is unavailable here): keep components >= 0.5% of faces
    parts = mesh.split(only_watertight=False)
    keep = [p for p in parts if len(p.faces) >= 0.005 * len(mesh.faces)]
    import trimesh
    mesh = trimesh.util.concatenate(keep)
    mesh.export(out)
    print('done', len(mesh.faces), flush=True)
