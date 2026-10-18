


const Button = ({
  children,          
  size = "md",        
  type = "button",    
  onClick,           
  disabled = false,   
  className = "",     
}) => {
  // Define padding and text size for different button sizes 
  const sizes = {     
    sm: "px-3 py-1 text-sm",
    md: "px-5 py-2 text-sm",
    lg: "px-6 py-3 text-base",
  };
  
  // Define the button background color based on its text
  const colors = {
    Follow: "bg-button-primary",        
    "Log in": "bg-button-primary",       
    "Logging in...": "bg-button-primary",
    Following: "bg-bg-tertiary",        
    Message: "bg-bg-tertiary",          
  };

  // Determine the button color based on its text content, defaulting to a tertiary background if not specified
  const buttonColor = colors[children] || "bg-bg-tertiary";

  // Apply dynamic classes based on size, color, and additional classes
  return (
    <button
      type={type}
      onClick={onClick}
      className={`
          ${sizes[size]}
          ${buttonColor}
          text-white        
          font-semibold     
          rounded-lg        
          cursor-pointer    
          hover:brightness-110            
          transition-all    
          duration-200        
          disabled:opacity-50        
          disabled:cursor-not-allowed       
          ${className}
        `}
      disabled={disabled}
    >
      {children}
    </button>
  );
};

export default Button;


// Reusable button for Instagram icons
export const WidgetButton = ({
  icon: Icon,            
  onClick,              
  disabled = false,      
  className = "",        
  ariaLabel,             
  background = false,    
}) => {

  // Render an icon button with an optional background
  return (
    <button
      type="button"  
      onClick={onClick}    
      disabled={disabled}   
      aria-label={ariaLabel} 
      className={`
        flex
        items-center    
        justify-center  
        w-10 h-10       
        rounded-lg
        text-white
        cursor-pointer
        hover:bg-bg-tertiary
        disabled:opacity-50
        disabled:cursor-not-allowed
        ${background ? "bg-bg-tertiary" : "bg-transparent"}       
        ${className}
      `}
    >
      <Icon size={24} />   
    </button>
  );

};