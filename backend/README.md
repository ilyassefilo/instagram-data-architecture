# Documentation Backend
This will contain any major changes that the whole team must know to procced in the frontend.

## Folder Structure 
each function that will help to acheive something small but too repetitive we will put it at utils folder , like **generateToken** , like verifying data and all of things.

## Usage of Middleware 
The middlware are a piece of code that intercept the request before reaching it's final destination. we have 2 big ones in this (and I am pretty sure we won't need another one other than them)
* authMiddlware : This does check token is valid or not , what we mean by a valid token , first it have to match our way of making tokens (which means , it must comes from our backend).
* rbac : This one check the role of the user to check if we have the nessery role to access the resource.

* New branch created : Rayane_branch
