"""Test release guards without opening an FTP connection."""
from itertools import product
from pathlib import Path
from runpy import run_path

root=Path(__file__).resolve().parents[1]
target_for=run_path(str(root/'deploy/preview.py'))['deployment_target']
sha='a'*40
accepted=[]
for target,branch,event,approval in product(['production','preview',''],['main','develop','other'],['push','workflow_dispatch','pull_request'],[sha,'b'*40,'']):
    env=dict(DEPLOY_TARGET=target,GITHUB_REF='refs/heads/'+branch,GITHUB_EVENT_NAME=event,GITHUB_SHA=sha,APPROVED_SHA=approval)
    try:
        live=target_for(env)
    except ValueError:
        continue
    accepted.append((target,branch,event,approval,live))
assert accepted==[('production','main','workflow_dispatch',sha,True)]+[
    ('preview','develop','push',a,False) for a in [sha,'b'*40,'']]
workflows=root.parent/'.github/workflows'
assert 'LIVE_FTPS_PASSWORD' not in (workflows/'preview.yml').read_text()
assert 'push:' not in (workflows/'production.yml').read_text()
print('81 deployment combinations verified')
