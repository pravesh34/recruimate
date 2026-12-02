"""Read one public LinkedIn job posting (the page a logged-out visitor sees).

Used only when the Jobs CLI cannot resolve a LinkedIn job's details without a
signed-in LinkedIn session. One request per user action, no login, no cookies,
cached for an hour. RecruiMate never applies or contacts anyone.
"""
from __future__ import annotations

import html
import re
import time

import httpx

_CACHE: dict[str, tuple[float, dict]] = {}
_TTL = 3600
_UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0 Safari/537.36"
)


class LinkedInPublicError(Exception):
    pass


def _text(fragment: str) -> str:
    fragment = re.sub(r"<br\s*/?>|</p>|</li>", "\n", fragment, flags=re.I)
    fragment = re.sub(r"<li[^>]*>", "- ", fragment, flags=re.I)
    fragment = re.sub(r"<[^>]+>", " ", fragment)
    fragment = html.unescape(fragment)
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in fragment.splitlines()]
    return "\n".join(line for line in lines if line)


def _first(pattern: str, page: str) -> str:
    m = re.search(pattern, page, re.S)
    return _text(m.group(1)) if m else ""


def parse_posting(page: str, job_id: str) -> dict:
    description = _first(r'class="show-more-less-html__markup[^"]*"[^>]*>(.*?)</div>', page)
    criteria = [
        _text(c) for c in re.findall(r'class="description__job-criteria-text[^"]*"[^>]*>(.*?)</span>', page, re.S)
    ]
    return {
        "id": f"linkedin:{job_id}",
        "source": "linkedin",
        "source_job_id": job_id,
        "title": _first(r'class="top-card-layout__title[^"]*"[^>]*>(.*?)</h2>', page),
        "employer": _first(r'class="topcard__org-name-link[^"]*"[^>]*>(.*?)</a>', page),
        "location": _first(r'class="topcard__flavor topcard__flavor--bullet"[^>]*>(.*?)</span>', page),
        "description": description,
        "experience_level": criteria[0] if criteria else "",
        "employment_type": criteria[1] if len(criteria) > 1 else "",
        "source_url": f"https://www.linkedin.com/jobs/view/{job_id}",
    }


async def fetch_posting(job_ref: str) -> dict:
    job_id = job_ref.split(":", 1)[-1].strip()
    if not job_id.isdigit() or len(job_id) > 20:
        raise LinkedInPublicError("Not a LinkedIn job id.")
    cached = _CACHE.get(job_id)
    if cached and time.time() - cached[0] < _TTL:
        return dict(cached[1])
    url = f"https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/{job_id}"
    try:
        async with httpx.AsyncClient(timeout=15, follow_redirects=True, headers={"User-Agent": _UA}) as client:
            resp = await client.get(url)
    except httpx.HTTPError as exc:
        raise LinkedInPublicError(f"LinkedIn could not be reached: {exc}") from exc
    if resp.status_code == 429:
        raise LinkedInPublicError("LinkedIn is rate-limiting requests. Wait a minute and try again.")
    if resp.status_code != 200:
        raise LinkedInPublicError(f"LinkedIn returned HTTP {resp.status_code} for this posting.")
    job = parse_posting(resp.text, job_id)
    if len(job["description"]) < 40:
        raise LinkedInPublicError("This LinkedIn posting has no public description.")
    _CACHE[job_id] = (time.time(), job)
    return dict(job)
