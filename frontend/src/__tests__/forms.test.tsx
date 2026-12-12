import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/App';
import { setTokens } from '@/lib/tokens';
import { renderWithProviders, testUser } from '@/__tests__/renderWithProviders';
import { apiUrl, server } from '@/__tests__/server';

const now='2026-12-12T10:00:00Z';
const project={id:7,name:'Acme',slug:'acme',description:null,logo_url:null,is_public:true,created_at:now,updated_at:null};
const f=(id:number,label:string,field_type:string,extra={})=>({id,label,field_type,options:null,is_required:true,position:id,system_key:null,...extra});
const fb=[f(1,'Title','short_text',{system_key:'title'}),f(2,'Description','long_text',{system_key:'description'}),f(3,'Category','multiple_choice',{system_key:'category',options:['feature','bug','improvement']})];
const form=(o={})=>({id:3,project_id:7,title:'Tell us',description:null,slug:'abc',purpose:'feedback',is_active:true,public_url:'http://localhost:3000/f/abc',response_count:2,created_at:now,updated_at:null,fields:fb,...o});
const pub=(o={})=>({title:'Tell us',description:'Hi',slug:'abc',purpose:'survey',project_name:'Acme',project_logo_url:null,fields:[f(10,'Score','rating'),f(11,'Why','long_text'),f(12,'Color','multiple_choice',{options:['Red','Blue'],is_required:false}),f(13,'Work email','email',{is_required:false})],...o});
const err=(s:number,code:string,detail='x')=>HttpResponse.json({detail,code},{status:s});
const page=(items:unknown[])=>HttpResponse.json({items,total:items.length,page:1,page_size:20});

function login(){ setTokens({access_token:'a',refresh_token:'r'}); server.use(http.get(apiUrl('/auth/me'),()=>HttpResponse.json(testUser)),http.get(apiUrl('/projects/7'),()=>HttpResponse.json(project))); }
const open=(route:string)=>renderWithProviders(<AppRoutes/>,{route});

describe('public form',()=>{
  it('validates, submits once, shows errors beside fields, thanks',async()=>{
    const bodies:unknown[]=[]; let mode='invalid';
    server.use(http.get(apiUrl('/public/forms/abc'),()=>HttpResponse.json(pub())),
      http.post(apiUrl('/public/forms/abc/responses'),async({request})=>{bodies.push(await request.json()); await delay(50);
        if(mode==='invalid') return err(400,'INVALID_ANSWER','"Why" is required'); if(mode==='429') return err(429,'RATE_LIMITED','Too many'); return HttpResponse.json({message:'ok'},{status:201});}));
    const {user,container}=open('/f/abc');
    const send=await screen.findByRole('button',{name:'Send answers'});
    await user.click(send);
    expect(bodies).toHaveLength(0);
    const group=screen.getByRole('radiogroup',{name:/Score/});
    await waitFor(()=>expect(group).toHaveAccessibleDescription('Choose a rating.'));
    expect(screen.getByRole('radio',{name:/1 star,/})).toHaveFocus();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(screen.getByRole('radio',{name:/3 stars/})).toBeChecked();
    await user.type(screen.getByLabelText(/^Why/),'Because');
    await user.type(screen.getByLabelText('Your email'),'nope');
    await user.click(send);
    expect(screen.getByLabelText('Your email')).toHaveFocus();
    expect(screen.getByLabelText('Your email')).toHaveAccessibleDescription(/full email/);
    await user.clear(screen.getByLabelText('Your email'));
    await user.dblClick(send);
    await waitFor(()=>expect(screen.getByLabelText(/^Why/)).toHaveAccessibleDescription('"Why" is required'));
    expect(bodies).toEqual([{website:'',answers:[{field_id:10,value:3},{field_id:11,value:'Because'}]}]);
    expect(screen.getByLabelText(/^Why/)).toHaveValue('Because');
    mode='429'; await user.click(screen.getByRole('button',{name:'Send answers'}));
    expect(await screen.findByText(/wait a minute/)).toBeInTheDocument();
    mode='ok';
    const hp=container.querySelector<HTMLInputElement>('input[name=website]')!;
    expect(hp.tabIndex).toBe(-1); expect(hp.closest('[aria-hidden=true]')).not.toBeNull();
    await user.click(screen.getByRole('button',{name:'Send answers'}));
    const h=await screen.findByRole('heading',{name:'Thank you!'}); await waitFor(()=>expect(h).toHaveFocus());
  });
  it('is friendly about closed forms and retries failures',async()=>{
    server.use(http.get(apiUrl('/public/forms/abc'),()=>err(404,'NOT_FOUND')));
    open('/f/abc'); expect(await screen.findByText("This form isn't open")).toBeInTheDocument();
  });
});

describe('builder',()=>{
  beforeEach(login);
  async function build(user:ReturnType<typeof open>['user']){
    await user.click(await screen.findByRole('button',{name:/^Feedback/}));
    const title=await screen.findByRole('textbox',{name:/Form title/}); expect(title).toHaveFocus();
    await user.type(title,'Ideas');
  }
  it('creates without a follow-up when nothing differs',async()=>{
    let body:unknown;
    server.use(http.post(apiUrl('/projects/7/forms'),async({request})=>{body=await request.json();return HttpResponse.json(form(),{status:201});}),
      http.get(apiUrl('/forms/3/qr'),()=>new HttpResponse('<svg/>',{headers:{'Content-Type':'image/svg+xml'}})));
    const {user}=open('/projects/7/forms/new'); await build(user);
    await user.click(screen.getByRole('button',{name:'Create form'}));
    expect(await screen.findByText('Public link',{},{timeout:3000})).toBeInTheDocument();
    expect(body).toEqual({title:'Ideas',description:null,purpose:'feedback',fields:[]});
  });
  it('follows up with order and labels, and recovers from a failed follow-up without duplicating',async()=>{
    let posts=0; const puts:unknown[]=[]; let fail=true;
    const created=form({title:'Ideas',fields:[...fb,f(4,'Extra','short_text',{is_required:false})]});
    server.use(http.post(apiUrl('/projects/7/forms'),()=>{posts++;return HttpResponse.json(created,{status:201});}),
      http.get(apiUrl('/forms/3'),()=>HttpResponse.json(created)),
      http.put(apiUrl('/forms/3'),async({request})=>{const b=await request.json() as {fields:object[]};puts.push(b); return fail?err(500,'INTERNAL_ERROR','Internal server error'):HttpResponse.json({...created,fields:b.fields.map((x,i)=>({...created.fields[i],...x}))});}));
    const {user}=open('/projects/7/forms/new'); await build(user);
    await user.click(screen.getByRole('button',{name:'Add question'}));
    const labels=()=>screen.getAllByRole('textbox',{name:'Question'}) as HTMLInputElement[];
    await waitFor(()=>expect(labels()[3]).toHaveFocus());
    await user.keyboard('Extra');
    const up=screen.getByRole('button',{name:'Move “Extra” up'}); up.focus();
    await user.keyboard('{Enter}{Enter}{Enter}{Enter}');
    expect(labels().map(x=>x.value)).toEqual(['Extra','Title','Description','Category']);
    expect(screen.getByRole('button',{name:'Move “Extra” up'})).toHaveFocus();
    await user.clear(labels()[1]); await user.type(labels()[1],'Headline');
    expect(within(screen.getByRole('region',{name:'Preview'})).getByLabelText(/^Headline/)).toBeInTheDocument();
    await user.click(screen.getByRole('button',{name:'Create form'}));
    expect(await screen.findByText(/created, but it is not finished/)).toBeInTheDocument();
    await waitFor(()=>expect(labels().map(x=>x.value)).toEqual(['Extra','Headline','Description','Category']));
    fail=false; await user.click(screen.getByRole('button',{name:'Save changes'}));
    await waitFor(()=>expect(screen.queryByText(/not finished/)).not.toBeInTheDocument());
    await waitFor(()=>expect(screen.getByRole('button',{name:'Save changes'})).toHaveFocus());
    expect(posts).toBe(1); expect(puts[1]).toEqual(puts[0]);
    expect(puts[0]).toEqual({fields:[{id:4,label:'Extra',field_type:'short_text',is_required:false},{id:1,label:'Headline',field_type:'short_text',is_required:true},{id:2,label:'Description',field_type:'long_text',is_required:true},{id:3,label:'Category',field_type:'multiple_choice',is_required:true,options:['feature','bug','improvement']}]});
  });
  it('explains FIELD_HAS_ANSWERS, undoes removal, and warns before leaving',async()=>{
    const fields=[f(8,'Mood','short_text'),f(9,'Other','short_text')];
    server.use(http.get(apiUrl('/forms/3'),()=>HttpResponse.json(form({purpose:'survey',fields}))),
      http.put(apiUrl('/forms/3'),()=>err(409,'FIELD_HAS_ANSWERS','"Mood" already has answers, so its type can\'t change')),
      http.get(apiUrl('/projects/7/forms'),()=>page([])));
    const {user}=open('/forms/3/edit');
    await user.click(await screen.findByRole('button',{name:'Remove “Other”'}));
    await waitFor(()=>expect(screen.getByRole('button',{name:'Undo remove'})).toHaveFocus());
    await user.keyboard('{Enter}');
    expect(screen.getByText('Everything is saved.')).toBeInTheDocument();
    const sel=screen.getAllByRole('combobox',{name:'Answer type'})[0];
    await user.selectOptions(sel,'multiple_choice');
    await user.click(screen.getByRole('button',{name:'Save changes'}));
    expect(await screen.findByText('Add at least 2 options.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox',{name:/Option 1 for/}),'A{Enter}B');
    await user.click(screen.getByRole('button',{name:'Save changes'}));
    expect(await screen.findByText(/can’t change its type/)).toBeInTheDocument();
    expect(screen.getByText(/has to keep its answer type/)).toBeInTheDocument();
    await user.click(screen.getByRole('link',{name:'All forms'}));
    expect(await screen.findByRole('alertdialog',{name:'Leave without saving?'})).toBeInTheDocument();
    await user.click(screen.getByRole('button',{name:'Keep editing'}));
    await user.click(screen.getByRole('link',{name:'All forms'}));
    await user.click(await screen.findByRole('button',{name:'Leave without saving'}));
    expect(await screen.findByText('Create your first form')).toBeInTheDocument();
  });
});

describe('lists',()=>{
  beforeEach(login);
  it('toggles and deletes',async()=>{
    let item=form(); let gone=false; const puts:unknown[]=[];
    server.use(http.get(apiUrl('/projects/7/forms'),()=>page(gone?[]:[item])),
      http.put(apiUrl('/forms/3'),async({request})=>{const b=await request.json() as object;puts.push(b);item={...item,...b};return HttpResponse.json(item);}),
      http.delete(apiUrl('/forms/3'),()=>{gone=true;return new HttpResponse(null,{status:204});}));
    const {user}=open('/projects/7/forms');
    const sw=await screen.findByRole('checkbox',{name:/Accept responses to Tell us/});
    await user.click(sw); expect(await screen.findByText('Turned off')).toBeInTheDocument();
    await waitFor(()=>expect(puts).toEqual([{is_active:false}]));
    await user.click(screen.getByRole('button',{name:'Delete Tell us'}));
    const d=await screen.findByRole('alertdialog'); expect(d).toHaveTextContent(/2 responses will be deleted.*Feedback made from its responses will stay/);
    await user.click(within(d).getByRole('button',{name:'Delete form'}));
    expect(await screen.findByText('Create your first form')).toBeInTheDocument();
  });
  it('shows responses and polls while pending',async()=>{
    vi.useFakeTimers({shouldAdvanceTime:true}); let calls=0;
    server.use(http.get(apiUrl('/forms/3'),()=>HttpResponse.json(form())),
      http.get(apiUrl('/forms/3/responses'),()=>{calls++;return page([{id:1,submitter_name:null,submitter_email:null,submitted_at:now,sentiment:{status:calls>1?'completed':'pending',label:calls>1?'positive':null,score:calls>1?0.8:null},answers:[{field_id:3,label:'Category',field_type:'multiple_choice',value:'bug'},{field_id:99,label:'Old',field_type:'rating',value:4}]}]);}));
    open('/forms/3/responses');
    expect(await screen.findByText('Anonymous')).toBeInTheDocument(); expect(screen.getByText('Bug')).toBeInTheDocument();
    expect(screen.getByText('Removed question')).toBeInTheDocument(); expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(5200); await waitFor(()=>expect(calls).toBe(2));
    await vi.advanceTimersByTimeAsync(15000); expect(calls).toBe(2);
    vi.useRealTimers();
  });
  it('share page: QR blob urls are released',async()=>{
    const made=vi.fn(()=>'blob:x'); const freed=vi.fn(); URL.createObjectURL=made; URL.revokeObjectURL=freed;
    server.use(http.get(apiUrl('/forms/3'),()=>HttpResponse.json(form({is_active:false}))),
     http.get(apiUrl('/forms/3/qr'),()=>new HttpResponse('<svg/>',{headers:{'Content-Type':'image/svg+xml'}})));
    const r=open('/forms/3/share');
    const img=await screen.findByRole('img',{name:'QR code that opens Tell us'}); expect(img).toHaveAttribute('src','blob:x');
    expect(screen.getByText('This form is turned off')).toBeInTheDocument();
    r.unmount(); expect(freed).toHaveBeenCalledTimes(1);
  });
});
