import { useState, useEffect } from 'react'
import { useAuth } from '@contexts/AuthContext'
import sparkLogo from '/spark.svg'

export default function TitleBarComponent() {
    const [viewUser, setViewerUser] = useState(null);
    const [viewUserAge, setViewerAge] = useState(null);
    const { fetchWithAuth, isAuthenticated } = useAuth();  

    async function fetchViewUser() {
        if (!isAuthenticated) {
            setViewerAge(null)
            setViewerUser(null)
            return
        }
        const res = await fetchWithAuth(`/user/me`); 
        if (!res.ok) return;
        const data = await res.json();
        setViewerUser(data);
        setViewerAge(getAge(data.birthdate));
        console.log(data)
    }

    function getAge(date) {
        const birthDate = new Date(date);
        const today = new Date();
        let age = today.getFullYear() - birthDate.getFullYear();
        const monthDiff = today.getMonth() - birthDate.getMonth();
        if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) age--;
        return age;
    }

    useEffect(() => { fetchViewUser() }, [fetchWithAuth, isAuthenticated])

    return (
        <div className='w-full h-fit text-white flex items-center justify-between pb-4 px-8 border-b border-neutral-800 mb-4'>
            <div className='flex items-end justify-center space-x-1'>
                <h1 className='text-3xl tracking-[.025em] font-title font-semibold'>{viewUser?.first_name}</h1> {/* Shows the logged in users name just as an example, this would be the person you're chatting with tho */}
                <h3 className='text-lg text-primary font-title font-bold relative '>{viewUserAge}</h3>
            </div>
            <img src={sparkLogo} width={75} className='relative -top-0.5'/>
        </div>
    )
}