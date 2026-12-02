// A project Pages URL exposes the verified public owner and repository path.
const match=location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
const repository=location.pathname.split('/').filter(Boolean)[0];
if(match&&repository){
 const url=`https://github.com/${match[1]}/${encodeURIComponent(repository)}`;
 document.querySelectorAll('.repo-link').forEach(link=>{link.href=url;link.target='_blank';link.rel='noopener';});
}
