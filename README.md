LLM based sales assistant.

This directory includes a frontend, and a server directory.
The fronend and the server communicate through SSE. 
The LLM Searches the inventory and answers user queries based on available items.
It uses Redis if a Redis url is provided, if not, it falls back to local cache, to avoid multiple roundtrips to database.
